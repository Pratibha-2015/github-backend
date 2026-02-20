const fs = require("fs").promises;
const path = require("path");

async function logRepo() {
  const repoPath = path.resolve(process.cwd(), ".MyGit");
  const commitsPath = path.join(repoPath, "commits");

  try {
    // Check if commits directory exists
    try {
      await fs.access(commitsPath);
    } catch {
      console.log("📭 No commits yet.");
      return;
    }

    // Get all commit directories
    const commitDirs = await fs.readdir(commitsPath);

    if (commitDirs.length === 0) {
      console.log("📭 No commits yet.");
      return;
    }

    // Read all commit metadata
    const commits = [];

    for (const commitID of commitDirs) {
      const commitJsonPath = path.join(commitsPath, commitID, "commit.json");

      try {
        const commitData = await fs.readFile(commitJsonPath, "utf-8");
        const commitInfo = JSON.parse(commitData);

        // Get list of files in this commit (excluding commit.json)
        const commitDir = path.join(commitsPath, commitID);
        const allFiles = await fs.readdir(commitDir);
        const files = allFiles.filter(file => file !== "commit.json");

        commits.push({
          id: commitID,
          message: commitInfo.message,
          timestamp: commitInfo.timestamp || commitInfo.date,
          files: files,
        });
      } catch (err) {
        console.warn(`⚠️  Skipping invalid commit: ${commitID}`);
      }
    }

    // Sort by timestamp (newest first)
    commits.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    // Display commits
    console.log(`\n📚 Commit History (${commits.length} commits)\n`);
    console.log("=".repeat(60));

    commits.forEach((commit, index) => {
      const date = new Date(commit.timestamp);
      const dateStr = date.toLocaleString();

      console.log(`\n${index === 0 ? "🔵" : "⚪"} Commit: ${commit.id}`);
      console.log(`   Message: ${commit.message}`);
      console.log(`   Date: ${dateStr}`);
      console.log(`   Files: ${commit.files.join(", ") || "(none)"}`);
    });

    console.log("\n" + "=".repeat(60) + "\n");

  } catch (err) {
    console.error("❌ Unable to show log:", err.message);
  }
}

module.exports = { logRepo };
