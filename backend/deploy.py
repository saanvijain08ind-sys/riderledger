"""Deploy IAM role, Python 3.12 Lambda (riderledger-api), and Function URL in ap-southeast-2."""

from __future__ import annotations

import argparse
import io
import json
import os
import sys
import time
import zipfile

import boto3
from botocore.exceptions import ClientError

ROLE_NAME = "RiderLedgerLambdaRole"
FUNCTION_NAME = "riderledger-api"
TABLE_NAME = "RiderLedgerShifts"
BEDROCK_MODEL_ID = "apac.amazon.nova-lite-v1:0"


def build_zip_bytes(source_path: str) -> bytes:
    """Package lambda_function.py into an in-memory zip archive."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.write(source_path, arcname="lambda_function.py")
    return buf.getvalue()


def ensure_iam_role(iam_client, account_id: str, region: str, bucket_name: str) -> str:
    """Create or update least-privilege IAM role for RiderLedger Lambda."""
    trust_policy = {
        "Version": "2012-10-17",
        "Statement": [
            {
                "Effect": "Allow",
                "Principal": {"Service": "lambda.amazonaws.com"},
                "Action": "sts:AssumeRole",
            }
        ],
    }

    created = False
    try:
        role_arn = iam_client.get_role(RoleName=ROLE_NAME)["Role"]["Arn"]
    except iam_client.exceptions.NoSuchEntityException:
        role_arn = iam_client.create_role(
            RoleName=ROLE_NAME,
            AssumeRolePolicyDocument=json.dumps(trust_policy),
            Description="Least-privilege execution role for RiderLedger Lambda API",
        )["Role"]["Arn"]
        created = True

    iam_client.attach_role_policy(
        RoleName=ROLE_NAME,
        PolicyArn="arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole",
    )

    inline_policy = {
        "Version": "2012-10-17",
        "Statement": [
            {
                "Sid": "S3UploadsReadWrite",
                "Effect": "Allow",
                "Action": ["s3:GetObject", "s3:PutObject"],
                "Resource": f"arn:aws:s3:::{bucket_name}/*",
            },
            {
                "Sid": "DynamoDBShiftsAccess",
                "Effect": "Allow",
                "Action": ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:Query"],
                "Resource": f"arn:aws:dynamodb:{region}:{account_id}:table/{TABLE_NAME}",
            },
            {
                "Sid": "TextractDetectDocumentText",
                "Effect": "Allow",
                "Action": ["textract:DetectDocumentText"],
                "Resource": "*",
            },
            {
                "Sid": "BedrockNovaLiteInvoke",
                "Effect": "Allow",
                "Action": ["bedrock:InvokeModel"],
                "Resource": [
                    f"arn:aws:bedrock:{region}:{account_id}:inference-profile/{BEDROCK_MODEL_ID}",
                    "arn:aws:bedrock:*::foundation-model/amazon.nova-lite-v1:0",
                ],
            },
        ],
    }

    iam_client.put_role_policy(
        RoleName=ROLE_NAME,
        PolicyName="RiderLedgerLeastPrivilegePolicy",
        PolicyDocument=json.dumps(inline_policy),
    )

    if created:
        time.sleep(10)
    return role_arn


def deploy_lambda(
    profile: str,
    region: str,
    bucket_name: str,
    lambda_source: str,
) -> str:
    """Create or update Lambda function and its public Function URL."""
    session = boto3.Session(profile_name=profile, region_name=region)
    account_id = session.client("sts").get_caller_identity()["Account"]
    iam_client = session.client("iam")
    lambda_client = session.client("lambda")

    role_arn = ensure_iam_role(iam_client, account_id, region, bucket_name)
    zip_bytes = build_zip_bytes(lambda_source)

    env_vars = {
        "TABLE_NAME": TABLE_NAME,
        "BUCKET_NAME": bucket_name,
        "BEDROCK_MODEL_ID": BEDROCK_MODEL_ID,
    }

    try:
        lambda_client.get_function(FunctionName=FUNCTION_NAME)
        lambda_client.update_function_code(FunctionName=FUNCTION_NAME, ZipFile=zip_bytes)
        lambda_client.get_waiter("function_updated_v2").wait(FunctionName=FUNCTION_NAME)
        lambda_client.update_function_configuration(
            FunctionName=FUNCTION_NAME,
            Role=role_arn,
            Runtime="python3.12",
            Handler="lambda_function.lambda_handler",
            Timeout=30,
            MemorySize=512,
            Environment={"Variables": env_vars},
        )
        lambda_client.get_waiter("function_updated_v2").wait(FunctionName=FUNCTION_NAME)
    except lambda_client.exceptions.ResourceNotFoundException:
        for attempt in range(4):
            try:
                lambda_client.create_function(
                    FunctionName=FUNCTION_NAME,
                    Runtime="python3.12",
                    Role=role_arn,
                    Handler="lambda_function.lambda_handler",
                    Code={"ZipFile": zip_bytes},
                    Timeout=30,
                    MemorySize=512,
                    Environment={"Variables": env_vars},
                )
                break
            except ClientError as exc:
                if "InvalidParameterValueException" in str(exc) and attempt < 3:
                    time.sleep(5)
                else:
                    raise
        lambda_client.get_waiter("function_active_v2").wait(FunctionName=FUNCTION_NAME)

    cors_config = {
        "AllowOrigins": ["*"],
        "AllowMethods": ["GET", "POST"],
        "AllowHeaders": ["content-type"],
    }

    try:
        url_resp = lambda_client.get_function_url_config(FunctionName=FUNCTION_NAME)
        lambda_client.update_function_url_config(
            FunctionName=FUNCTION_NAME,
            AuthType="NONE",
            Cors=cors_config,
        )
        function_url = url_resp["FunctionUrl"]
    except lambda_client.exceptions.ResourceNotFoundException:
        url_resp = lambda_client.create_function_url_config(
            FunctionName=FUNCTION_NAME,
            AuthType="NONE",
            Cors=cors_config,
        )
        function_url = url_resp["FunctionUrl"]

    permissions = [
        {
            "StatementId": "FunctionURLAllowPublicAccess",
            "Action": "lambda:InvokeFunctionUrl",
            "Principal": "*",
            "FunctionUrlAuthType": "NONE",
        },
        {
            "StatementId": "FunctionURLAllowPublicInvokeFunction",
            "Action": "lambda:InvokeFunction",
            "Principal": "*",
            "InvokedViaFunctionUrl": True,
        },
    ]
    for perm in permissions:
        try:
            lambda_client.add_permission(FunctionName=FUNCTION_NAME, **perm)
        except lambda_client.exceptions.ResourceConflictException:
            pass

    print(f"ROLE_ARN={role_arn}")
    print(f"FUNCTION_URL={function_url}")
    return function_url


def main() -> int:
    parser = argparse.ArgumentParser(description="Deploy RiderLedger Lambda backend")
    parser.add_argument("--profile", default="default", help="AWS CLI profile name")
    parser.add_argument("--region", default="ap-southeast-2", help="AWS region")
    parser.add_argument("--bucket", required=True, help="S3 upload bucket name")
    parser.add_argument(
        "--source",
        default=os.path.join(os.path.dirname(__file__), "lambda_function.py"),
        help="Path to lambda_function.py",
    )
    args = parser.parse_args()

    try:
        deploy_lambda(args.profile, args.region, args.bucket, args.source)
        return 0
    except ClientError as exc:
        print(f"AWS error: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
