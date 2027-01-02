import { createClient } from
    "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabase = createClient(
    "https://bkuvgnlvcxiqhjqhbutu.supabase.co",
    "sb_publishable_g833eL2keXIt_1asJVqxow_vxBeQUwr"
);

const DATA_BUCKET = "Data";
const VIDEO_BUCKET = "Videos";

let currentUser = null;
let profileUsername = null;
let userVideos = [];


const pfp = document.getElementById("profile-pfp");
const usernameElement = document.getElementById("profile-username");
const videoCount = document.getElementById("video-count");
const arbuzCount = document.getElementById("arbuz-count");
const arbuzButton = document.getElementById("arbuz-button");
const videosContainer = document.getElementById("profile-videos");
const followersContainer = document.getElementById("profile-followers");

const pfpCache = new Map();
const DEFAULT_AVATAR = "https://bkuvgnlvcxiqhjqhbutu.supabase.co/storage/v1/object/public/Data/PFP/defalut.png";

function loadProfilePicture(username, imgElement = pfp) {
  if (!username) {
    imgElement.src = DEFAULT_AVATAR;
    return;
  }

  // 1. Jeśli mamy już wynik w cache, użyj go natychmiast bez żadnych zapytań
  if (pfpCache.has(username)) {
    imgElement.src = pfpCache.get(username);
    return;
  }

  const cleanUsername = username
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ł/g, "l")
    .replace(/Ł/g, "L");

  const { data } = supabase.storage
    .from("Data")
    .getPublicUrl(`PFP/${cleanUsername}.png`);

  const publicUrl = data?.publicUrl;

  if (!publicUrl) {
    imgElement.src = DEFAULT_AVATAR;
    return;
  }

  // 2. Zabezpieczenie przed pętlą błędów (gdyby domyślny awatar też nie istniał)
  imgElement.onerror = () => {
    imgElement.onerror = null; // Wyłącz handler, aby uniknąć nieskończonej pętli requestów!
    pfpCache.set(username, DEFAULT_AVATAR); // Zapamiętaj, że ten user nie ma pliku (nie pytaj ponownie)
    imgElement.src = DEFAULT_AVATAR;
  };

  imgElement.onload = () => {
    pfpCache.set(username, publicUrl); // Zapamiętaj poprawny URL
  };

  // 3. Ustaw src tylko wtedy, gdy różni się od obecnego (zapobiega przeładowaniu)
  if (imgElement.src !== publicUrl) {
    imgElement.src = publicUrl;
  }
}

async function initializeAuth() {
    const { data: sessionData, error } =
        await supabase.auth.getSession();

    if (error) throw error;

    currentUser = sessionData.session?.user ?? null;

    if (!currentUser) {
        const { data, error: authError } =
            await supabase.auth.signInAnonymously();

        if (authError) throw authError;

        currentUser = data.user;
    }
}

async function loadProfile() {
    const params = new URLSearchParams(window.location.search);
    profileUsername = params.get("user");

    if (!profileUsername) {
        usernameElement.textContent = "Nie podano użytkownika";
        videosContainer.textContent =
            "Dodaj ?user=NazwaUżytkownika do adresu.";
        return;
    }

    usernameElement.textContent = profileUsername;

    // Domyślne zdjęcie profilowe.
    // Później można podłączyć bucket Avatars.
    await loadProfilePicture(profileUsername);

    const { data, error } = await supabase
        .from("videos")
        .select("id, vid_name, data, kto_wyslal, title")
        .ilike("kto_wyslal", profileUsername)
        .order("id", { ascending: false });

    if (error) throw error;

    userVideos = data || [];

    videoCount.textContent = userVideos.length;

    displayVideos();

    await loadFollowers();
}


function displayVideos() {
    videosContainer.innerHTML = "";

    if (userVideos.length === 0) {
        videosContainer.textContent =
            "Ten użytkownik nie ma jeszcze filmów.";
        return;
    }

    userVideos.forEach(video => {
        const card = document.createElement("article");
        card.className = "profile-video-card";

        const title = document.createElement("h3");
        title.className = "profile-video-title";
        title.textContent = video.title || "Bez tytułu";

        const playIcon = document.createElement("span");
        playIcon.className = "profile-video-play";
        playIcon.textContent = "▶";

        card.appendChild(playIcon);
        card.appendChild(title);

        card.addEventListener("click", () => {
            const url = new URL("index.html", window.location.href);
            url.searchParams.set("video", video.id);
            window.location.href = url.href;
        });

        videosContainer.appendChild(card);
    });
}


async function loadFollowers() {
    const { data, error } = await supabase
        .from("user_follows")
        .select("follower_id")
        .eq("following_name", profileUsername);

    if (error) throw error;

    arbuzCount.textContent = data.length;

    followersContainer.innerHTML = "";

    if (data.length === 0) {
        followersContainer.textContent =
            "Nikt jeszcze nie dał arbuza.";
        return;
    }

    data.forEach(follower => {
        const item = document.createElement("div");
        item.className = "profile-follower";

        const name = document.createElement("span");
        name.textContent = "Użytkownik " +
            follower.follower_id.slice(0, 8);

        item.appendChild(name);
        followersContainer.appendChild(item);
    });

    const alreadyFollowed = data.some(
        follower => follower.follower_id === currentUser.id
    );

    document.getElementById("arbuz-button-text").textContent =
        alreadyFollowed ? "Dano arbuza" : "Daj  arbuza";

    arbuzButton.hidden = false;
}

async function toggleArbuz() {
    if (!currentUser || !profileUsername) return;

    if (arbuzButton.disabled) return;

    arbuzButton.disabled = true;

    try {
        const { data: existing, error: selectError } =
            await supabase
                .from("user_follows")
                .select("follower_id")
                .eq("follower_id", currentUser.id)
                .eq("following_name", profileUsername)
                .maybeSingle();

        if (selectError) throw selectError;

        if (existing) {
            const { error } = await supabase
                .from("user_follows")
                .delete()
                .eq("follower_id", currentUser.id)
                .eq("following_name", profileUsername);

            if (error) throw error;
        } else {
            const { error } = await supabase
                .from("user_follows")
                .insert({
                    follower_id: currentUser.id,
                    following_name: profileUsername
                });

            if (error) throw error;
        }

        await loadFollowers();

    } catch (error) {
        console.error("Błąd arbuzowania:", error);
        alert("Nie udało się zmienić obserwowania.");
    } finally {
        arbuzButton.disabled = false;
    }
}

arbuzButton.addEventListener("click", toggleArbuz);



async function startProfile() {
    console.log("PROFILE.JS URUCHOMIONY");

    try {
        console.log("Logowanie...");
        await initializeAuth();

        console.log("Pobieranie profilu...");
        await loadProfile();

        console.log("Profil załadowany!");

    } catch (error) {
        console.error("BŁĄD PROFILU:", error);

        usernameElement.textContent = "Błąd ładowania profilu";

        videosContainer.textContent =
            error.message || "Nieznany błąd";
    }
}

startProfile();