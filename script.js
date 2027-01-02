import { createClient } from
    "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabase = createClient(
    "https://bkuvgnlvcxiqhjqhbutu.supabase.co",
    "sb_publishable_g833eL2keXIt_1asJVqxow_vxBeQUwr"
);

const DATA_BUCKET = "Data";
const VIDEO_BUCKET = "Videos";

// ELEMENTS
const player = document.getElementById("main-video");
const username = document.getElementById("video-username");
const title = document.getElementById("video-title");

const pineapple = document.getElementById("pineapple");
const dislike = document.getElementById("dislike");

const pineappleCount = document.getElementById("pineapple-count");
const dislikeCount = document.getElementById("dislike-count");

const feed = document.getElementById("video-feed");
let currentUsername = "Użytkownik";

let videos = [];
let currentIndex = 0;
let reactionBusy = false;
let scrollLocked = false;


// AUTHENTICATION

async function initializeAuth() {
  const { data, error } = await supabase.auth.getSession();

  if (error || !data.session) {
    location.href = "konto.html";
    return false;
  }

  const user = data.session.user;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("username")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Błąd profilu:", profileError);
    return false;
  }

  if (!profile?.username) {
    location.href = "konto.html";
    return false;
  }

  currentUsername = profile.username;
  return true;
}



function openVideoFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const videoId = params.get("video");

    if (!videoId) return;

    const index = videos.findIndex(
        video => String(video.id) === String(videoId)
    );

    if (index === -1) {
        console.warn("Nie znaleziono filmu o ID:", videoId);
        return;
    }

    currentIndex = index;

    // Wyświetl znaleziony film
    showVideo(currentIndex);
}


// VIDEO URL
function getVideoUrl(filename) {
    return supabase.storage
        .from(VIDEO_BUCKET)
        .getPublicUrl(filename).data.publicUrl;
}


// LOAD VIDEOS
async function loadVideos() {
    const { data, error } = await supabase
        .from("videos")
        .select("id, vid_name, data, kto_wyslal, title")
        .order("id", { ascending: false });

    if (error) {
        console.error("Błąd pobierania filmów z tabeli videos:", error);
        title.textContent = "Nie udało się pobrać filmów.";
        return;
    }

    videos = (data || []).map(video => ({
        ...video,
        "vid-name": video.vid_name
    }));

    if (videos.length === 0) {
        title.textContent = "Brak filmów.";
        return;
    }

    await showVideo(0);
    openVideoFromUrl();
}



// SHOW VIDEO
async function showVideo(index) {
    if (index < 0 || index >= videos.length) return;

    currentIndex = index;

    const video = videos[index];

    player.preload = "none";
    player.pause();
    player.src = getVideoUrl(video["vid-name"]);
    player.load();

    player.play().catch(() => {
        console.log("Odtwarzanie wymaga kliknięcia.");
    });

    username.textContent =
        "@" + (video.kto_wyslal || "user");

    title.textContent =
        video.title || "Untitled video";

    pineapple.disabled = false;
    dislike.disabled = false;

    await loadReactions(video.id);

    const commentCountElement = document.getElementById("comment-count");

    if (commentCountElement) {
        const { count, error } = await supabase
            .from("comments")
            .select("id", { count: "exact", head: true })
            .eq("video_id", video.id);

        if (error) {
            console.error("Błąd liczenia komentarzy:", error);
            commentCountElement.textContent = "0";
        } else {
            commentCountElement.textContent = count ?? 0;
        }
    }
}


// LOAD REACTIONS
async function loadReactions(videoId) {
    const id = String(videoId);

    const { data: counts, error: countError } = await supabase
        .rpc("get_video_reaction_counts", {
            p_video_id: id
        });

    if (countError) {
        console.error("Count error:", countError);
        return;
    }

    const { data: { user }, error: userError } =
        await supabase.auth.getUser();

    if (userError || !user) {
        console.error("User error:", userError);
        return;
    }

    const { data: ownReaction, error: reactionError } =
        await supabase
            .from("video_reactions")
            .select("reaction")
            .eq("video_id", id)
            .eq("user_id", user.id)
            .maybeSingle();

    if (reactionError) {
        console.error("Reaction error:", reactionError);
        return;
    }

    const result = counts?.[0] || {
        pineapple: 0,
        dislike: 0
    };

    pineappleCount.textContent = result.pineapple;
    dislikeCount.textContent = result.dislike;

    pineapple.classList.toggle(
        "active",
        ownReaction?.reaction === "pineapple"
    );

    dislike.classList.toggle(
        "active",
        ownReaction?.reaction === "dislike"
    );

    pineapple.setAttribute(
        "aria-pressed",
        String(ownReaction?.reaction === "pineapple")
    );

    dislike.setAttribute(
        "aria-pressed",
        String(ownReaction?.reaction === "dislike")
    );
}


// SAVE REACTION
async function selectReaction(type) {
    if (reactionBusy || !videos[currentIndex]) return;

    reactionBusy = true;

    pineapple.disabled = true;
    dislike.disabled = true;

    const videoId = String(videos[currentIndex].id);

    try {
        const { data: { user }, error: userError } =
            await supabase.auth.getUser();

        if (userError || !user) {
            throw userError || new Error("Brak zalogowanego użytkownika.");
        }

        const { data: current, error } = await supabase
            .from("video_reactions")
            .select("reaction")
            .eq("video_id", videoId)
            .eq("user_id", user.id)
            .maybeSingle();

        if (error) throw error;

        if (current?.reaction === type) {

            // REMOVE REACTION
            const { error: deleteError } = await supabase
                .from("video_reactions")
                .delete()
                .eq("video_id", videoId)
                .eq("user_id", user.id);

            if (deleteError) throw deleteError;

        } else {

            // ADD OR CHANGE REACTION
            const { error: saveError } = await supabase
                .from("video_reactions")
                .upsert({
                    video_id: videoId,
                    user_id: user.id,
                    reaction: type
                }, {
                    onConflict: "video_id,user_id"
                });

            if (saveError) throw saveError;
        }

        // UPDATE COUNTS
        if (
            videos[currentIndex] &&
            String(videos[currentIndex].id) === videoId
        ) {
            await loadReactions(videoId);
        }

    } catch (error) {
        console.error("Reaction save error:", error);
    } finally {
        reactionBusy = false;
        pineapple.disabled = false;
        dislike.disabled = false;
    }
}


// REACTION BUTTONS
pineapple.addEventListener("click", () => {
    selectReaction("pineapple");
});

dislike.addEventListener("click", () => {
    selectReaction("dislike");
});


// DESKTOP SCROLL
window.addEventListener("wheel", event => {
    if (
        !document.getElementById("home").classList.contains("active") ||
        scrollLocked
    ) return;

    scrollLocked = true;

    if (event.deltaY > 0) {
        showVideo(currentIndex + 1);
    } else if (event.deltaY < 0) {
        showVideo(currentIndex - 1);
    }

    commentsPanel.hidden = true;
    commentButton.setAttribute("aria-pressed", "false");

    setTimeout(() => {
        scrollLocked = false;
    }, 500);

}, { passive: true });


// MOBILE TOUCH
let touchStartY = 0;
let touchLocked = false;

window.addEventListener("touchstart", event => {
    touchStartY = event.touches[0].clientY;
}, { passive: true });

window.addEventListener("touchend", event => {
    if (
        !document.getElementById("home").classList.contains("active") ||
        touchLocked
    ) return;

    const difference =
        touchStartY - event.changedTouches[0].clientY;

    if (Math.abs(difference) < 40) return;

    touchLocked = true;

    if (difference > 0) {
        showVideo(currentIndex + 1);
    } else {
        showVideo(currentIndex - 1);
    }

    setTimeout(() => {
        touchLocked = false;
    }, 500);

}, { passive: true });




document.getElementById("home-button").addEventListener("click", () => {
    openTab("home");
});



// START APP
async function startApp() {
  const loggedIn = await initializeAuth();

  if (!loggedIn) return;

  await loadVideos();
}


document.getElementById("video-username")
    .addEventListener("click", () => {
        const username = videos[currentIndex]["kto_wyslal"];

        window.location.href =
            "profile.html?user=" + encodeURIComponent(username);
    });




// ELEMENTY KOMENTARZY

const commentButton = document.getElementById("comment");
const commentsPanel = document.getElementById("comments-panel");
const closeComments = document.getElementById("close-comments");
const commentsList = document.getElementById("comments-list");
const commentForm = document.getElementById("comment-form");
const commentInput = document.getElementById("comment-input");
const commentCount = document.getElementById("comment-count");




// POBIERANIE AKTUALNEGO FILMU

function getCommentVideo() {
    return videos[currentIndex];
}


// WYŚWIETLANIE KOMENTARZY

async function loadComments() {
    const video = getCommentVideo();
    if (!video) return;

    commentsList.textContent = "Ładowanie komentarzy...";

    const { data: comments, error } = await supabase
        .from("comments")
        .select("id, video_id, comment_order, kto_wyslal, co_wyslal")
        .eq("video_id", video.id)
        .order("comment_order", { ascending: true });

    if (error) {
        console.error("Błąd pobierania komentarzy:", error);
        commentsList.textContent = "Nie udało się pobrać komentarzy.";
        return;
    }

    commentsList.innerHTML = "";
    commentCount.textContent = comments.length;

    if (comments.length === 0) {
        commentsList.textContent = "Brak komentarzy.";
        return;
    }

    comments.forEach(comment => {
        const item = document.createElement("div");
        item.className = "comment-item";

        const username = document.createElement("div");
        username.className = "comment-username";
        username.textContent = comment.kto_wyslal || "Użytkownik";

        const content = document.createElement("div");
        content.textContent = comment.co_wyslal || "";

        if (content.textContent === "Usunąłeś(-ęłaś) tę wiadomość"
            || content.textContent === "<Video note omitted>"
            || content.textContent === "Ta wiadomość została usunięta") {
            content.textContent = "Komentarz usunięty";
            content.style.color = "gray";
        }

        item.appendChild(username);
        item.appendChild(content);
        commentsList.appendChild(item);
    });
}


// OTWIERANIE OKNA

commentButton.addEventListener("click", () => {
    commentsPanel.hidden = false;
    commentButton.setAttribute("aria-pressed", "true");

    loadComments();
});


// ZAMYKANIE OKNA

closeComments.addEventListener("click", () => {
    commentsPanel.hidden = true;
    commentButton.setAttribute("aria-pressed", "false");
});


// DODAWANIE KOMENTARZA

commentForm.addEventListener("submit", async event => {
    event.preventDefault();

    const content = commentInput.value.trim();
    const video = getCommentVideo();

    if (!content || !video) return;

    const submitButton = commentForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;

    try {
        const { data: lastComment, error: lastError } = await supabase
            .from("comments")
            .select("comment_order")
            .eq("video_id", video.id)
            .order("comment_order", { ascending: false })
            .limit(1);

        if (lastError) throw lastError;

        const nextOrder = (lastComment?.[0]?.comment_order ?? 0) + 1;

        const { error: insertError } = await supabase
            .from("comments")
            .insert({
                video_id: video.id,
                comment_order: nextOrder,
                kto_wyslal: currentUsername,
                co_wyslal: content
            });

        if (insertError) throw insertError;

        commentInput.value = "";
        await loadComments();

        const { count, error: countError } = await supabase
            .from("comments")
            .select("id", { count: "exact", head: true })
            .eq("video_id", video.id);

        if (!countError) commentCount.textContent = count ?? 0;

    } catch (error) {
        console.error("Błąd komentarza:", error);
        alert("Nie udało się dodać komentarza.");
    } finally {
        submitButton.disabled = false;
    }
});

startApp();