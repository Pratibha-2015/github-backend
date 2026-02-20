const fs = require("fs").promises;
const path = require("path");
const { s3, S3_BUCKET } = require("../config/aws-config");

async function pullRepo() {
  const repoPath = path.resolve(process.cwd(), ".MyGit");
  const commitsPath = path.join(repoPath, "commits");

  console.log("📁 Repo path:", repoPath);
  console.log("📁 Commits path:", commitsPath);

  try {
    // Ensure commits directory exists
    await fs.mkdir(commitsPath, { recursive: true });

    // List all objects in S3
    const data = await s3
      .listObjectsV2({
        Bucket: S3_BUCKET,
        Prefix: "commits/",
      })
      .promise();

    if (!data.Contents || data.Contents.length === 0) {
      console.log("No commits found in S3.");
      return;
    }

    console.log(`📦 Found ${data.Contents.length} objects in S3`);

    const downloadPromises = [];

    for (const object of data.Contents) {
      const key = object.Key;
      console.log("🔍 S3 Key:", key);

      // Skip folder markers
      if (key.endsWith('/')) {
        console.log("  ⏭️  Skipping folder marker");
        continue;
      }

      downloadPromises.push(
        downloadFile(key, commitsPath)
          .catch(err => ({
            error: err,
            file: key
          }))
      );
    }

    const results = await Promise.all(downloadPromises);
    const failures = results.filter(r => r?.error);

    if (failures.length > 0) {
      console.error(`Failed to download ${failures.length} files:`);
      failures.forEach(f => console.error(`  - ${f.file}: ${f.error.message}`));
    } else {
      console.log(`✓ All ${results.length} files pulled from S3 successfully.`);
    }

    return { success: failures.length === 0, failures };

  } catch (err) {
    console.error("Unable to pull:", err);
    throw err;
  }
}

async function downloadFile(s3Key, localCommitsPath) {
  // Remove 'commits/' prefix
  const relativePath = s3Key.replace(/^commits\//, '');
  const localFilePath = path.join(localCommitsPath, relativePath);

  console.log(`  ⬇️  Downloading to: ${localFilePath}`);

  // Create parent directory
  await fs.mkdir(path.dirname(localFilePath), { recursive: true });

  // Download from S3
  const params = {
    Bucket: S3_BUCKET,
    Key: s3Key,
  };

  const fileContent = await s3.getObject(params).promise();
  await fs.writeFile(localFilePath, fileContent.Body);

  console.log(`  ✅ Downloaded: ${path.basename(localFilePath)}`);

  return localFilePath;
}

module.exports = { pullRepo };
