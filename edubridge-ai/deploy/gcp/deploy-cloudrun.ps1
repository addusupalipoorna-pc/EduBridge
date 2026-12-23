param(
  [Parameter(Mandatory=$true)][string]$ProjectId,
  [string]$Region = "us-central1",
  [string]$CloudSqlInstance = "",
  [switch]$ExecuteDeploy
)

$ErrorActionPreference = "Stop"
$SaEmail = "edubridge-runtime@$ProjectId.iam.gserviceaccount.com"
$BucketName = "$ProjectId-edubridge-artifacts"

Write-Host "EduBridge AI GCP Setup Plan for Project: $ProjectId ($Region)"
Write-Host "Note: Enabling Cloud Run, Cloud SQL, Vertex AI & Storage APIs may incur GCP billing."
if (-not $ExecuteDeploy) {
  Write-Host "DRY-RUN MODE: Pass -ExecuteDeploy to execute provisioning & Cloud Build."
  exit 0
}

gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com aiplatform.googleapis.com secretmanager.googleapis.com storage.googleapis.com logging.googleapis.com monitoring.googleapis.com sqladmin.googleapis.com --project $ProjectId

gcloud iam service-accounts create edubridge-runtime --display-name "EduBridge AI Runtime (Least Privilege)" --project $ProjectId 2>$null

foreach ($role in @(
  "roles/aiplatform.user",
  "roles/secretmanager.secretAccessor",
  "roles/storage.objectAdmin",
  "roles/logging.logWriter",
  "roles/monitoring.metricWriter",
  "roles/cloudsql.client",
  "roles/run.invoker"
)) {
  gcloud projects add-iam-policy-binding $ProjectId --member "serviceAccount:$SaEmail" --role $role
}

gcloud storage buckets create "gs://$BucketName" --location $Region --uniform-bucket-level-access --public-access-prevention --project $ProjectId 2>$null
gcloud artifacts repositories create edubridge-ai --repository-format docker --location $Region --project $ProjectId 2>$null

$ShortSha = (git rev-parse --short HEAD 2>$null)
if (-not $ShortSha) { $ShortSha = "v1" }
gcloud builds submit --config deploy/gcp/cloudbuild.yaml --substitutions "_REGION=$Region,SHORT_SHA=$ShortSha" --project $ProjectId .
