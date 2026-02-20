const fs = require("fs").promises;
const path = require("path");

async function statusRepo() {
  const repoPath = path.resolve(process.cwd(), ".MyGit");
  const stagingPath = path.join(repoPath, "staging");
  const commitsPath = path.join(repoPath, "commits");
  const workingDir = path.resolve(process.cwd());

  try {
    // Get staged files
    const stagedFiles = await getStagedFiles(stagingPath);

    // Get latest commit files
    const latestCommitFiles = await getLatestCommitFiles(commitsPath);

    // Get working directory files (excluding .MyGit and system files)
    const workingFiles = await getWorkingFiles(workingDir);

    // Categorize files
    const modified = [];
    const untracked = [];
    const deleted = [];

    for (const file of workingFiles) {
      // Skip if file is staged
      if (stagedFiles.includes(file)) continue;

      // Check if file exists in latest commit
      if (latestCommitFiles.has(file)) {
        // Check if modified
        const isModified = await isFileModified(
          path.join(workingDir, file),
          latestCommitFiles.get(file)
        );
        if (isModified) {
          modified.push(file);
        }
      } else {
        // File not in latest commit = untracked
        untracked.push(file);
      }
    }

    // Check for deleted files (in last commit but not in working dir)
    for (const [file] of latestCommitFiles) {
      if (!workingFiles.includes(file) && !stagedFiles.includes(file)) {
        deleted.push(file);
      }
    }

    // Display status
    displayStatus(stagedFiles, modified, untracked, deleted);

  } catch (err) {
    console.error("❌ Unable to show status:", err.message);
  }
}

async function getStagedFiles(stagingPath) {
  try {
    const files = await fs.readdir(stagingPath);
    return files;
  } catch {
    return [];
  }
}

async function getLatestCommitFiles(commitsPath) {
  const filesMap = new Map();

  try {
    const commitDirs = await fs.readdir(commitsPath);

    if (commitDirs.length === 0) return filesMap;

    // Read all commits and find the latest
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

    if (commits.length === 0) return filesMap;

    // Sort by timestamp (newest first)
    commits.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    const latestCommit = commits[0];

    // Get files from latest commit
    const latestCommitPath = path.join(commitsPath, latestCommit.id);
    const files = await fs.readdir(latestCommitPath);

    for (const file of files) {
      if (file === "commit.json") continue;

      const filePath = path.join(latestCommitPath, file);
      filesMap.set(file, filePath);
    }

  } catch {
    // No commits yet
  }

  return filesMap;
}

async function getWorkingFiles(workingDir) {
  const files = await fs.readdir(workingDir);

  // Filter out directories, .MyGit, node_modules, etc.
  const projectFiles = [];

  // Files to ignore
  const ignoreFiles = [
    'node_modules',
    'package.json',
    'package-lock.json',
    'index.js',           // Your Git system file
    'commit.json',        // Metadata file
    '.env',               // Environment variables
    '.gitignore',
  ];

  for (const file of files) {
    // Skip hidden files and ignored files
    if (file.startsWith('.')) continue;
    if (ignoreFiles.includes(file)) continue;

    const filePath = path.join(workingDir, file);

    try {
      const stats = await fs.stat(filePath);

      // Skip directories
      if (stats.isDirectory()) continue;

      projectFiles.push(file);
    } catch {
      // Skip files we can't read
    }
  }

  return projectFiles;
}
async function isFileModified(workingFilePath, commitFilePath) {
  try {
    const workingContent = await fs.readFile(workingFilePath);
    const commitContent = await fs.readFile(commitFilePath);

    return !workingContent.equals(commitContent);
  } catch {
    return true; // If can't read, consider modified
  }
}

function displayStatus(staged, modified, untracked, deleted) {
  console.log("\n📊 Repository Status\n");
  console.log("=".repeat(50));

  // Staged files
  if (staged.length > 0) {
    console.log("\n✅ Changes staged for commit:");
    staged.forEach(file => console.log(`   ${file}`));
  }

  // Modified files
  if (modified.length > 0) {
    console.log("\n📝 Changes not staged for commit:");
    console.log("   (use 'node index.js add <file>' to stage)");
    modified.forEach(file => console.log(`   ${file} (modified)`));
  }

  // Deleted files
  if (deleted.length > 0) {
    console.log("\n🗑️  Deleted files:");
    console.log("   (use 'node index.js add <file>' to stage deletion)");
    deleted.forEach(file => console.log(`   ${file} (deleted)`));
  }

  // Untracked files
  if (untracked.length > 0) {
    console.log("\n❓ Untracked files:");
    console.log("   (use 'node index.js add <file>' to track)");
    untracked.forEach(file => console.log(`   ${file}`));
  }

  // Clean state
  if (staged.length === 0 && modified.length === 0 && untracked.length === 0 && deleted.length === 0) {
    console.log("\n✨ Working directory clean - nothing to commit");
  }

  console.log("\n" + "=".repeat(50) + "\n");
}

module.exports = { statusRepo };
