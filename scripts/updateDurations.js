const path = require("path");
const fs = require("fs");
const { MongoClient } = require("mongodb");

// Setup ffmpeg & ffprobe using installers
const ffmpegInstaller = require("@ffmpeg-installer/ffmpeg");
const ffprobeInstaller = require("@ffprobe-installer/ffprobe");

const ffmpeg = require("fluent-ffmpeg");
ffmpeg.setFfmpegPath(ffmpegInstaller.path);
ffmpeg.setFfprobePath(ffprobeInstaller.path);

const mongoURI = "mongodb://localhost:27017";
const dbName = "playmeDB";
const collectionName = "videos";

// Adjust this path if your folder structure is different
const baseVideoDir = path.join(__dirname, "..", "public", "videos");

function formatDuration(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

async function getDuration(filePath) {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err) return reject(err);
      const durationSec = metadata.format.duration;
      resolve(formatDuration(durationSec));
    });
  });
}

async function run() {
  const client = new MongoClient(mongoURI);
  try {
    await client.connect();
    const db = client.db(dbName);
    const collection = db.collection(collectionName);

    const genres = fs.readdirSync(baseVideoDir);

    for (const genre of genres) {
      const genrePath = path.join(baseVideoDir, genre);
      if (!fs.statSync(genrePath).isDirectory()) continue;

      const files = fs.readdirSync(genrePath).filter(f => f.endsWith(".mp4"));

      for (const file of files) {
        const fullPath = path.join(genrePath, file);
        const relativePath = `/videos/${genre}/${file}`;

        try {
          const duration = await getDuration(fullPath);

          const result = await collection.updateOne(
            { path: relativePath },
            { $set: { duration } }
          );

          if (result.modifiedCount > 0) {
            console.log(`✅ Updated ${file} with duration ${duration}`);
          } else {
            console.warn(`⚠️  No DB entry found for ${file}`);
          }

        } catch (err) {
          console.error(`❌ Failed to process ${file}:`, err.message);
        }
      }
    }

  } catch (err) {
    console.error("DB connection failed:", err);
  } finally {
    await client.close();
  }
}

run();
