const fs = require("fs").promises;
const path = require("path");
const { v4: uuidv4 } = require("uuid");

async function commitRepo(message) {
  const repoPath = path.resolve(process.cwd(), ".MyGit");
  const stagedPath = path.join(repoPath, "staging");
  const commitPath = path.join(repoPath, "commits");

  try {
    // Check if there are staged files
    let files;
    try {
      files = await fs.readdir(stagedPath);
    } catch {
      console.log("❌ No files staged for commit.");
      console.log("💡 Use 'node index.js add <file>' to stage files first.");
      return;
    }

    if (files.length === 0) {
      console.log("❌ No files staged for commit.");
      console.log("💡 Use 'node index.js add <file>' to stage files first.");
      return;
    }

    const commitID = uuidv4();
    const commitDir = path.join(commitPath, commitID);
    await fs.mkdir(commitDir, { recursive: true });

    // Copy staged files to commit directory
    for (const file of files) {
      await fs.copyFile(
        path.join(stagedPath, file),
        path.join(commitDir, file)
      );
    }

    // Create commit metadata
    await fs.writeFile(
      path.join(commitDir, "commit.json"),
      JSON.stringify({
        message,
        timestamp: new Date().toISOString(),
        files: files.length
      })
    );

    // Clear staging area after successful commit
    for (const file of files) {
      await fs.unlink(path.join(stagedPath, file));
    }

    console.log(`✅ Commit ${commitID} created with message: ${message}`);
    console.log(`📦 ${files.length} file(s) committed.`);

  } catch (err) {
    console.error("❌ Error committing files:", err.message);
  }
}

module.exports = { commitRepo };
