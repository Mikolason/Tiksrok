
import { createClient } from
    "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabase = createClient(
    "https://bkuvgnlvcxiqhjqhbutu.supabase.co",
    "sb_publishable_g833eL2keXIt_1asJVqxow_vxBeQUwr"
);

// ELEMENTY HTML

const searchInput = document.getElementById("search");
const videosContainer = document.getElementById("profile-videos");

let searchTimeout = null;


async function searchVideos(query) {

    query = query.trim();

    if (!query) {
        videosContainer.innerHTML =
            "<p>Wpisz frazę, aby wyszukać filmy.</p>";
        return;
    }

    videosContainer.innerHTML =
        "<p>Wyszukiwanie...</p>";

    try {

        // Wyszukiwanie po tytule
        const titleResult = await supabase
            .from("videos")
            .select("id, title, vid_name, kto_wyslal")
            .ilike("title", `%${query}%`)
            .limit(50);

        if (titleResult.error) throw titleResult.error;


        // Wyszukiwanie po autorze
        const authorResult = await supabase
            .from("videos")
            .select("id, title, vid_name, kto_wyslal")
            .ilike("kto_wyslal", `%${query}%`)
            .limit(50);

        if (authorResult.error) throw authorResult.error;


        // Wyszukiwanie po nazwie pliku
        const fileResult = await supabase
            .from("videos")
            .select("id, title, vid_name, kto_wyslal")
            .ilike("vid_name", `%${query}%`)
            .limit(50);

        if (fileResult.error) throw fileResult.error;


        // Łączenie wyników bez duplikatów
        const videosMap = new Map();

        [
            ...titleResult.data,
            ...authorResult.data,
            ...fileResult.data
        ].forEach(video => {
            videosMap.set(video.id, video);
        });

        const videos = Array.from(videosMap.values())
            .sort((a, b) => b.id - a.id);

        displayVideos(videos);

    } catch (error) {

        console.error("Błąd wyszukiwania:", error);

        videosContainer.textContent =
            "Wystąpił błąd podczas wyszukiwania.";

    }
}

function displayVideos(videos) {

    videosContainer.innerHTML = "";

    if (videos.length === 0) {

        videosContainer.textContent =
            "Nie znaleziono pasujących filmów.";

        return;
    }

    videos.forEach(video => {

        const card = document.createElement("article");
        card.className = "profile-video-card";

        const title = document.createElement("h3");
        title.className = "profile-video-title";

        title.textContent =
            video.title || "Bez tytułu";

        const author = document.createElement("p");
        author.textContent =
            "Autor: " + (video.kto_wyslal || "Nieznany");

        const playIcon = document.createElement("span");
        playIcon.className = "profile-video-play";
        playIcon.textContent = "▶";

        card.appendChild(playIcon);
        card.appendChild(title);
        card.appendChild(author);

        // Otwieranie filmu po kliknięciu
        card.addEventListener("click", () => {

            const url = new URL(
                "index.html",
                window.location.href
            );

            url.searchParams.set("video", video.id);

            window.location.href = url.href;

        });

        videosContainer.appendChild(card);

    });

}

searchInput.addEventListener("input", () => {

    clearTimeout(searchTimeout);

    const query = searchInput.value.trim();

    if (!query) {

        videosContainer.innerHTML =
            "<p>Wpisz frazę, aby wyszukać filmy.</p>";

        return;
    }

    searchTimeout = setTimeout(() => {
        searchVideos(query);
    }, 350);

});

videosContainer.innerHTML =
    "<p>Wpisz frazę, aby wyszukać filmy.</p>";
