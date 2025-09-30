const fs = require('fs');
const path = require('path');
const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path;
const ffmpeg = require('fluent-ffmpeg');
const Video = require('../models/Video');

ffmpeg.setFfmpegPath(ffmpegPath);

const thumbnailsDir = path.join(__dirname, '../public/thumbnails');
if (!fs.existsSync(thumbnailsDir)) fs.mkdirSync(thumbnailsDir, { recursive: true });

// Try to find existing thumbnail
function findThumbnail(videoTitle) {
  const exts = ['.jpg', '.jpeg', '.png'];
  for (const ext of exts) {
    const thumbPath = `/thumbnails/${videoTitle}${ext}`;
    if (fs.existsSync(path.join(__dirname, '../public', thumbPath))) {
      return thumbPath;
    }
  }
  return null;
}

// Generate thumbnail if none exists
async function generateThumbnail(videoFile, outputFile) {
  return new Promise((resolve) => {
    ffmpeg(videoFile)
      .on('end', () => resolve(`/thumbnails/${outputFile}`))
      .on('error', () => resolve('/thumbnails/default.jpg'))
      .screenshots({
        count: 1,
        folder: thumbnailsDir,
        filename: outputFile,
        size: '640x360',
        timemarks: ['3']
      });
  });
}

async function scanAndStoreVideos(baseDir = path.join(__dirname, '../public/videos')) {
  const genres = fs.readdirSync(baseDir);

  // Collect all valid file paths from folder
  const filesOnDisk = [];

  for (const genre of genres) {
    const genrePath = path.join(baseDir, genre);
    if (!fs.statSync(genrePath).isDirectory()) continue;

    const videoFiles = fs.readdirSync(genrePath);
    for (const file of videoFiles) {
      const ext = path.extname(file).toLowerCase();
      if (!['.mp4', '.mkv', '.avi', '.mov'].includes(ext)) continue;

      const videoTitle = path.basename(file, ext);
      const videoPath = `/videos/${genre}/${file}`;
      filesOnDisk.push(videoPath); // store for later deletion check

      let thumbPath = findThumbnail(videoTitle);
      if (!thumbPath) {
        const generatedName = `${videoTitle}.jpg`;
        thumbPath = await generateThumbnail(path.join(genrePath, file), generatedName);
        console.log(`🎨 Generated thumbnail for: ${videoTitle}`);
      }

      // Avoid duplicates
      const existing = await Video.findOne({ path: videoPath });
      if (!existing) {
        await Video.create({
          title: videoTitle,
          genre,
          path: videoPath,
          description: `${genre} video`,
          thumbnail: thumbPath
        });
        console.log(`✅ Added: ${videoTitle} (${genre})`);
      }
    }
  }

  // Remove videos from DB that are not in folder anymore
  const allDbVideos = await Video.find({});
  for (const dbVideo of allDbVideos) {
    if (!filesOnDisk.includes(dbVideo.path)) {
      await Video.deleteOne({ _id: dbVideo._id });
      console.log(`🗑 Removed missing video from DB: ${dbVideo.title}`);
    }
  }

  console.log('🎉 Folder scan complete and synced!');
}

module.exports = scanAndStoreVideos;
     