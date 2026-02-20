const fs = require("fs").promises;
const path = require("path");

async function revertRepo(commitID) {
  const repoPath = path.resolve(process.cwd(), ".MyGit");
  const commitsPath = path.join(repoPath, "commits");
  const commitDir = path.join(commitsPath, commitID);
  const projectRoot = path.resolve(repoPath, "..");

  try {
    // Check if commit exists
    try {
      await fs.access(commitDir);
    } catch {
      console.error(`❌ Commit ${commitID} not found!`);
      return;
    }

    const files = await fs.readdir(commitDir);

    // Filter out metadata files
    const projectFiles = files.filter(file => file !== "commit.json");

    if (projectFiles.length === 0) {
      console.log("⚠️  No files to revert in this commit.");
      return;
    }

    console.log(`📋 Files to restore:`);
    projectFiles.forEach(file => console.log(`   - ${file}`));

    // Copy files
    const copyPromises = projectFiles.map(async (file) => {
      const source = path.join(commitDir, file);
      const destination = path.join(projectRoot, file);

      await fs.copyFile(source, destination);
      return file;
    });

    await Promise.all(copyPromises);

    console.log(`✅ Commit ${commitID} reverted successfully!`);
    console.log(`📂 ${projectFiles.length} file(s) restored to working directory.`);

  } catch (err) {
    console.error("❌ Unable to revert:", err.message);
  }
}

module.exports = { revertRepo };
