document.addEventListener("DOMContentLoaded", () => {
  const searchInput = document.getElementById("searchInput");
  const videoResults = document.getElementById("videoResults");
  const genreButtonsContainer = document.getElementById("genreButtons");
  const loadMoreBtn = document.getElementById("loadMoreBtn");

  let allVideos = [];
  let displayedCount = 0;
  const pageSize = 6;

  // 1. Fetch random videos from backend API
  async function fetchVideos() {
    try {
      const res = await fetch("/api/videos/random");
      allVideos = await res.json();
      renderNextVideos(); // Load initial 6
    } catch (err) {
      console.error("Failed to fetch videos:", err);
    }
  }

  // 2. Render the next page of videos
  function renderNextVideos() {
    const videosToRender = allVideos.slice(displayedCount, displayedCount + pageSize);
    videosToRender.forEach(renderVideoCard);
    displayedCount += videosToRender.length;

    if (displayedCount >= allVideos.length) {
      loadMoreBtn.style.display = "none";
    } else {
      loadMoreBtn.style.display = "block";
    }
  }


// 3. Create and insert a video card element
function renderVideoCard(video) {
  const card = document.createElement("div");
  card.className = "video-card";
  card.setAttribute("data-title", video.title.toLowerCase());
  card.setAttribute("data-genre", video.genre.toLowerCase());

  card.innerHTML = `
    <a href="/video/${video._id}">
      <div class="video-wrapper">
        <img src="${video.thumbnail}" alt="${video.title}" />
        <span class="duration-badge">${video.duration || ""}</span>
      </div>
      <h3>${video.title}</h3>
    </a>
  `;
  videoResults.appendChild(card);
}

// load genres dynamically
  async function loadGenres() {
  try {
    const res = await fetch("/api/videos/genres");
    const genres = await res.json();

    const genreButtonsContainer = document.getElementById("genreButtons");

    // Clear any existing
    genreButtonsContainer.innerHTML = "";

    // Add "All" button first
    const allBtn = document.createElement("button");
    allBtn.classList.add("genre-btn", "active");
    allBtn.dataset.genre = "all";
    allBtn.textContent = "All";
    genreButtonsContainer.appendChild(allBtn);

    // Add buttons for each genre
    genres.forEach(genre => {
      const btn = document.createElement("button");
      btn.classList.add("genre-btn");
      btn.dataset.genre = genre.toLowerCase();
      btn.textContent = genre;
      genreButtonsContainer.appendChild(btn);
    });

    setupGenreFilter(); // 🧠 bind behavior
  } catch (err) {
    console.error("Failed to load genres:", err);
  }
}


  // 5. Setup genre filter button behavior
  function setupGenreFilter() {
  const genreButtons = document.querySelectorAll(".genre-btn");

  genreButtons.forEach(button => {
    button.addEventListener("click", async () => {
      const genre = button.dataset.genre.toLowerCase();

      // Style buttons
      genreButtons.forEach(btn => btn.classList.remove("active"));
      button.classList.add("active");

      // Fetch videos based on genre
      try {
        let res;
        if (genre === "all") {
          res = await fetch("/api/videos/random");
        } else {
          res = await fetch(`/api/videos/genre/${genre}`);
        }
        allVideos = await res.json();

        // Reset
        videoResults.innerHTML = "";
        displayedCount = 0;
        searchInput.value = ""; // clear search when changing genre
        renderNextVideos(); // Load first set

      } catch (err) {
        console.error("Failed to fetch genre videos:", err);
      }
    });
  });
}


  // 6. Text search filter
  searchInput.addEventListener("input", () => {
    const query = searchInput.value.toLowerCase();
    document.querySelectorAll(".video-card").forEach(card => {
      const title = card.dataset.title;
      const genre = card.dataset.genre;
      const match = title.includes(query) || genre.includes(query);
      card.style.display = match ? "block" : "none";
    });
  });

  // 7. Load more button click
  loadMoreBtn.addEventListener("click", renderNextVideos);

  // Run initial loaders
  loadGenres();     // ⬅️ Load genres first
  fetchVideos();    // ⬅️ Then load videos
});
