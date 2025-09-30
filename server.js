const express = require("express");
const mongoose = require("mongoose");
const path = require("path");
const bodyParser = require("body-parser");
const session = require("express-session");
const Video = require("./models/Video");
const User = require("./models/User");
const scanAndStoreVideos = require("./utils/folderScanner");

const app = express();
const PORT = process.env.PORT || 3000;

// EJS setup
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// Static files
app.use(express.static(path.join(__dirname, "public")));
app.use(bodyParser.urlencoded({ extended: true }));

// Session setup
app.use(session({
    secret: "playme_secret_key",
    resave: false,
    saveUninitialized: false
}));

// MongoDB connection
mongoose.connect("mongodb://127.0.0.1:27017/playmeDB", {
  useNewUrlParser: true,
  useUnifiedTopology: true,
}).then(() => {
  console.log("✅ Connected to MongoDB");
  scanAndStoreVideos();
}).catch(err => console.error("❌ MongoDB Error:", err));

/* ---------- ROUTES ---------- */

// Home page (protected)
app.get("/", async (req, res) => {
    if (!req.session.user) {
        return res.redirect("/login");
    }

    try {
        const videos = await Video.find().sort({ createdAt: -1 }).lean();
        res.render("index", { page: "home", videos });
    } catch (err) {
        console.error(err);
        res.send("Error loading videos.");
    }
});

/* --- SIGNUP --- */
app.get("/signup", (req, res) => {
    res.render("signup", { page: "signup" });
});

app.post("/signup", async (req, res) => {
    const { fullName, email, password, confirmPassword } = req.body;

    if (password !== confirmPassword) {
        return res.send("Passwords do not match!");
    }
    try {
        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.send("Email already registered. Please log in.");
        }

        const user = new User({ fullName, email, password });
        await user.save();

        req.session.user = { fullName: user.fullName, email: user.email };
        res.redirect("/");
    } catch (err) {
        console.error(err);
        res.send("Error creating account.");
    }
});

/* --- LOGIN --- */
app.get("/login", (req, res) => {
    res.render("login", { page: "login" });
});

app.post("/login", async (req, res) => {
    const { email, password } = req.body;
    try {
        const user = await User.findOne({ email }).lean();
        if (!user) {
            return res.send("No account found with that email.");
        }
        if (user.password !== password) {
            return res.send("Incorrect password.");
        }

        req.session.user = { fullName: user.fullName, email: user.email };
        res.redirect("/");
    } catch (err) {
        console.error(err);
        res.send("Error logging in.");
    }
});

/* --- ME PAGE (Protected) --- */
app.get("/me", async (req, res) => {
  if (!req.session.user) {
    return res.redirect("/login");
  }

  const user = await User.findOne({ email: req.session.user.email })
                         .populate("history.videoId")
                         .lean();

  const likedVideos = await Video.find({ likedBy: req.session.user.email }).lean();

  // ✅ Get distinct genres for the dropdown
  const genres = await Video.distinct("genre");

  res.render("me", {
    page: "me",
    user,
    history: user.history.reverse(),
    likedVideos,
    genres      // <== pass to EJS
  });
});



/* --- ABOUT PAGE --- */
app.get("/about", (req, res) => {
    res.render("about", { page: "about" });
});

/* --- LOGOUT --- */
app.get("/logout", (req, res) => {
    req.session.destroy(() => {
        res.redirect("/login");
    });
});

/* --- VIDEO PAGE (by ID) --- */
// Video page (just renders the page)
app.get("/video/:id", async (req, res) => {
  try {
    const video = await Video.findById(req.params.id).lean();
    if (!video) return res.status(404).send("Video not found");

    res.render("video", { page: "video", video, user: req.session.user });
  } catch (err) {
    console.error(err);
    res.status(500).send("Error loading video");
  }
});


/* --- API ROUTES --- */
app.get("/api/videos/random", async (req, res) => {
  const videos = await Video.aggregate([
    { $sample: { size: 15 } },
    { $project: { title: 1, genre: 1, path: 1, thumbnail: 1 } }
  ]);
  res.json(videos);
});

app.get("/api/videos/genre/:genre", async (req, res) => {
  const genre = req.params.genre.toLowerCase();
  const videos = await Video.find({ genre: new RegExp(genre, "i") })
    .select("title genre path thumbnail");
  res.json(videos);
});

app.get("/api/videos/search", async (req, res) => {
  const q = req.query.q || "";
  const regex = new RegExp(q, "i");
  const videos = await Video.find({
    $or: [{ title: regex }, { genre: regex }]
  }).select("title genre path thumbnail");
  res.json(videos);
});

app.get("/api/videos/genres", async (req, res) => {
  const genres = await Video.distinct("genre");
  res.json(genres);
});

/* --- LIKE / DISLIKE / WATCH --- */
app.post("/video/:id/like", async (req, res) => {
    if (!req.session.user) return res.status(401).send("Login required");
    const video = await Video.findById(req.params.id);
    const email = req.session.user.email;

    if (!video.likedBy.includes(email)) {
        video.likes++;
        video.likedBy.push(email);

        const dislikeIndex = video.dislikedBy.indexOf(email);
        if (dislikeIndex !== -1) {
            video.dislikes--;
            video.dislikedBy.splice(dislikeIndex, 1);
        }
        await video.save();
    }
    res.json({ likes: video.likes, dislikes: video.dislikes });
});

app.post("/video/:id/dislike", async (req, res) => {
    if (!req.session.user) return res.status(401).send("Login required");
    const video = await Video.findById(req.params.id);
    const email = req.session.user.email;

    if (!video.dislikedBy.includes(email)) {
        video.dislikes++;
        video.dislikedBy.push(email);

        const likeIndex = video.likedBy.indexOf(email);
        if (likeIndex !== -1) {
            video.likes--;
            video.likedBy.splice(likeIndex, 1);
        }
        await video.save();
    }
    res.json({ likes: video.likes, dislikes: video.dislikes });
});

app.post("/video/:id/watch", async (req, res) => {
    if (req.session.user) {
        const user = await User.findOne({ email: req.session.user.email });
        user.history.push({ videoId: req.params.id });
        await user.save();

        await Video.findByIdAndUpdate(req.params.id, { $inc: { views: 1 } });
    }
    res.sendStatus(200);
});

/* --- SEARCH SUGGESTIONS --- */
app.get("/search-suggestions", async (req, res) => {
    const query = req.query.q || "";
    const results = await Video.find({ title: { $regex: query, $options: "i" } })
                               .limit(5)
                               .select("title _id");
    res.json(results);
});

/* --- SORTED & FILTERED VIDEOS --- */
app.get("/videos", async (req, res) => {
    let sort = {};
    if (req.query.sort === "newest") sort = { createdAt: -1 };
    if (req.query.sort === "mostLiked") sort = { likes: -1 };
    if (req.query.sort === "mostViewed") sort = { views: -1 };

    let filter = {};
    if (req.query.genre) filter.genre = req.query.genre;

    const videos = await Video.find(filter).sort(sort);
    res.render("index", { page: "home", videos });
});

const multer = require("multer");
const fs = require("fs");
const upload = multer({ dest: "tmp/" });

app.post("/upload", upload.single("videoFile"), async (req, res) => {
  const genre = req.body.genre;
  const file = req.file;

  // Final path for the video
  const folderPath = path.join(__dirname, `public/videos/${genre}`);
  const finalPath = path.join(folderPath, file.originalname);

  // make sure folder exists
  if (!fs.existsSync(folderPath)) {
    fs.mkdirSync(folderPath, { recursive: true });
  }

  // move from tmp to target folder
  fs.renameSync(file.path, finalPath);

  // run scan
  await scanAndStoreVideos();

  res.redirect("/me?uploaded=true");
});





/* ---------- START SERVER ---------- */
app.listen(PORT, () => {
  console.log(`✅ Server running at http://localhost:${PORT}`);
});
