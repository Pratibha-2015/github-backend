const fs = require("fs").promises;
const path = require("path");
const { s3, S3_BUCKET } = require("../config/aws-config");

async function pushRepo() {
  const repoPath = path.resolve(process.cwd(), ".MyGit");
  const commitsPath = path.join(repoPath, "commits");

  try {
    // Validate directory exists
    await fs.access(commitsPath);

    const commitDirs = await fs.readdir(commitsPath);
    const uploadPromises = [];

    for (const commitDir of commitDirs) {
      const commitPath = path.join(commitsPath, commitDir);
      const stat = await fs.stat(commitPath);

      if (!stat.isDirectory()) continue;

      const files = await fs.readdir(commitPath);

      for (const file of files) {
        const filePath = path.join(commitPath, file);

        // Upload in parallel but with error handling
        uploadPromises.push(
          uploadFile(filePath, `commits/${commitDir}/${file}`)
            .catch(err => ({
              error: err,
              file: `commits/${commitDir}/${file}`
            }))
        );
      }
    }

    const results = await Promise.allSettled(uploadPromises);

    // Check for failures
    const failures = results
      .filter(r => r.status === 'rejected' || r.value?.error)
      .map(r => r.reason || r.value);

    if (failures.length > 0) {
      console.error(`Failed to upload ${failures.length} files:`);
      failures.forEach(f => console.error(`  - ${f.file}: ${f.error.message}`));
    } else {
      console.log(`✓ All ${results.length} files pushed to S3 successfully.`);
    }

    return { success: failures.length === 0, failures };

  } catch (err) {
    console.error("Error pushing to S3:", err);
    throw err;
  }
}

async function uploadFile(filePath, s3Key) {
  const fileContent = await fs.readFile(filePath);
  const params = {
    Bucket: S3_BUCKET,
    Key: s3Key,
    Body: fileContent,
  };

  return await s3.upload(params).promise();
}

module.exports = { pushRepo };
