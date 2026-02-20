const fs = require("fs").promises;
const path = require("path");
const { s3, S3_BUCKET } = require("../config/aws-config");

async function cloneRepo(targetPath) {
  // If no path provided, use current directory name + "-clone"
  const clonePath = targetPath
    ? path.resolve(targetPath)
    : path.resolve(process.cwd() + "-clone");

  const repoPath = path.join(clonePath, ".MyGit");
  const commitsPath = path.join(repoPath, "commits");

  try {
    // Check if target directory already exists
    try {
      await fs.access(clonePath);
      console.error(`❌ Directory '${clonePath}' already exists!`);
      console.log("💡 Choose a different path or delete the existing directory.");
      return;
    } catch {
      // Directory doesn't exist, which is good
    }

    console.log(`📦 Cloning repository to: ${clonePath}`);
    console.log(`🔍 Checking S3 bucket: ${S3_BUCKET}...`);

    // List all objects in S3
    const data = await s3
      .listObjectsV2({
        Bucket: S3_BUCKET,
        Prefix: "commits/",
      })
      .promise();

    if (!data.Contents || data.Contents.length === 0) {
      console.log("📭 No commits found in S3. Repository is empty.");

      // Create empty repo structure anyway
      await fs.mkdir(commitsPath, { recursive: true });
      console.log(`✅ Empty repository cloned to ${clonePath}`);
      return;
    }

    console.log(`📥 Found ${data.Contents.length} files in S3`);

    // Create directory structure
    await fs.mkdir(commitsPath, { recursive: true });

    // Download all files
    const downloadPromises = [];
    let fileCount = 0;

    for (const object of data.Contents) {
      const key = object.Key;

      // Skip folder markers
      if (key.endsWith('/')) continue;

      fileCount++;
      downloadPromises.push(
        downloadFile(key, commitsPath, fileCount)
          .catch(err => ({
            error: err,
            file: key
          }))
      );
    }

    console.log(`⬇️  Downloading ${fileCount} files...`);

    const results = await Promise.all(downloadPromises);
    const failures = results.filter(r => r?.error);

    if (failures.length > 0) {
      console.error(`\n❌ Failed to download ${failures.length} files:`);
      failures.forEach(f => console.error(`   - ${f.file}: ${f.error.message}`));
    } else {
      console.log(`\n✅ Successfully cloned ${fileCount} files!`);
    }

    // Find and checkout the latest commit
    await checkoutLatestCommit(commitsPath, clonePath);

    console.log(`\n🎉 Repository cloned to: ${clonePath}`);
    console.log(`💡 To use: cd ${path.basename(clonePath)}`);

  } catch (err) {
    console.error("❌ Unable to clone:", err.message);
    throw err;
  }
}

async function downloadFile(s3Key, localCommitsPath, fileNum) {
  // Remove 'commits/' prefix
  const relativePath = s3Key.replace(/^commits\//, '');
  const localFilePath = path.join(localCommitsPath, relativePath);

  // Create parent directory
  await fs.mkdir(path.dirname(localFilePath), { recursive: true });

  // Download from S3
  const params = {
    Bucket: S3_BUCKET,
    Key: s3Key,
  };

  const fileContent = await s3.getObject(params).promise();
  await fs.writeFile(localFilePath, fileContent.Body);

  // Show progress for every 5 files
  if (fileNum % 5 === 0) {
    process.stdout.write(`   Downloaded ${fileNum} files...\r`);
  }

  return localFilePath;
}

async function checkoutLatestCommit(commitsPath, clonePath) {
  try {
    // Get all commit directories
    const commitDirs = await fs.readdir(commitsPath);

    if (commitDirs.length === 0) return;

    // Read all commit metadata to find latest
    const commits = [];

    for (const commitID of commitDirs) {
      const commitJsonPath = path.join(commitsPath, commitID, "commit.json");

      try {
        const commitData = await fs.readFile(commitJsonPath, "utf-8");
        const commitInfo = JSON.parse(commitData);

        commits.push({
          id: commitID,
          timestamp: commitInfo.timestamp || commitInfo.date,
        });
      } catch {
        // Skip invalid commits
      }
    }

    if (commits.length === 0) return;

    // Sort by timestamp (newest first)
    commits.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    const latestCommit = commits[0];

    console.log(`\n📂 Checking out latest commit: ${latestCommit.id}`);

    // Copy files from latest commit to working directory
    const latestCommitPath = path.join(commitsPath, latestCommit.id);
    const files = await fs.readdir(latestCommitPath);

    // Filter out commit.json
    const projectFiles = files.filter(file => file !== "commit.json");

    for (const file of projectFiles) {
      const source = path.join(latestCommitPath, file);
      const destination = path.join(clonePath, file);
      await fs.copyFile(source, destination);
    }

    if (projectFiles.length > 0) {
      console.log(`   ✅ Restored ${projectFiles.length} file(s) to working directory`);
    }

  } catch (err) {
    console.warn("⚠️  Could not checkout latest commit:", err.message);
  }
}

module.exports = { cloneRepo };
