const mongoose = require("mongoose");

const videoSchema = new mongoose.Schema({
    title: String,
    genre: String,
    path: String,
    description: String,
    thumbnail: String,
    likes: { type: Number, default: 0 },
    dislikes: { type: Number, default: 0 },
    likedBy: [String],  // emails
    dislikedBy: [String],
    views: { type: Number, default: 0 }
}, { timestamps: true });

module.exports = mongoose.model("Video", videoSchema);
