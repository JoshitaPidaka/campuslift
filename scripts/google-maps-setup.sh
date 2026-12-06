# CampusLift: Google Maps key setup.
# Run in Google Cloud Shell (shell.cloud.google.com) after adding a billing account.
# Creates a project, links billing, turns on the three map services and makes a key that only
# works on the CampusLift website and only for those services. Prints the key at the end.
bash <<'SETUP'
set -euo pipefail
SITES="https://campuslift-weld.vercel.app/*,http://localhost:3000/*"

# Your billing account's ID (Billing → Account management), or leave empty to use the first open one
BILLING=""
if [ -z "$BILLING" ]; then
  BILLING=$(gcloud billing accounts list --filter=open=true --format="value(name)" --limit=1)
  BILLING=${BILLING#billingAccounts/}
fi
if [ -z "$BILLING" ]; then
  echo "No open billing account found for $(gcloud config get-value account 2>/dev/null). These are visible:"
  gcloud billing accounts list
  echo "Put your billing account ID in BILLING=\"\" at the top and paste this again."
  exit 1
fi

PROJECT="campuslift-maps-$((RANDOM % 900000 + 100000))"
echo "Creating project $PROJECT ..."
gcloud projects create "$PROJECT" --name="CampusLift Maps" --quiet
gcloud billing projects link "$PROJECT" --billing-account="$BILLING" --quiet

echo "Turning on Maps JavaScript, Places (New) and Geocoding ..."
for try in 1 2 3 4; do
  if gcloud services enable maps-backend.googleapis.com places.googleapis.com \
      geocoding-backend.googleapis.com apikeys.googleapis.com --project="$PROJECT" --quiet; then
    break
  fi
  [ "$try" = 4 ] && exit 1
  echo "Billing is still switching on; trying again in 20 seconds ..."
  sleep 20
done

echo "Making the key ..."
gcloud services api-keys create --project="$PROJECT" --key-id=campuslift-web \
  --display-name="CampusLift website" \
  --allowed-referrers="$SITES" \
  --api-target=service=maps-backend.googleapis.com \
  --api-target=service=places.googleapis.com \
  --api-target=service=geocoding-backend.googleapis.com --quiet >/dev/null

echo
echo "Done. Your CampusLift Google Maps key (add it in Vercel as CL_GOOGLE_MAPS_KEY):"
echo
gcloud services api-keys get-key-string campuslift-web --project="$PROJECT" --format="value(keyString)"
echo
SETUP
