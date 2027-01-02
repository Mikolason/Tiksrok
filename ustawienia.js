import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabase = createClient(
  "https://bkuvgnlvcxiqhjqhbutu.supabase.co",
  "sb_publishable_g833eL2keXIt_1asJVqxow_vxBeQUwr"
);

const usernameInput = document.getElementById("username");
const message = document.getElementById("message");
const pfp = document.getElementById("profile-pfp");

let currentUser = null;
let currentUsername = "";

function showMessage(text) {
  message.textContent = text;
}

async function initialize() {
  const { data, error } = await supabase.auth.getSession();

  if (error || !data.session) {
    location.href = "konto.html";
    return;
  }

  currentUser = data.session.user;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("username")
    .eq("id", currentUser.id)
    .maybeSingle();

  if (profileError) {
    showMessage("Błąd pobierania profilu: " + profileError.message);
    return;
  }

  if (!profile) {
    showMessage("Nie znaleziono profilu użytkownika.");
    return;
  }

  currentUsername = profile.username;
  usernameInput.innerHTML = currentUsername;

  loadProfilePicture(currentUsername, pfp);
}


// WYLOGOWANIE

document.getElementById("logout").addEventListener("click", async () => {
  showMessage("Wylogowywanie...");

  const { error } = await supabase.auth.signOut();

  if (error) {
    showMessage("Błąd wylogowania: " + error.message);
    return;
  }

  location.href = "konto.html";
});

const pfpCache = new Map();

function loadProfilePicture(username, imgElement) {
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

document.getElementById("pfp").onclick = () => {
    changePfp();
};

const pickerOpts = {
  types: [
    {
      description: "Images",
      accept: {
        "image/*": [".png"],
      },
    },
  ],
  excludeAcceptAllOption: true,
  multiple: false,
};

let fileHandle;

async function changePfp() {
  try {
    // 1. Sprawdź, czy globalna zmienna currentUsername jest już załadowana
    if (!currentUsername) {
      showMessage("Poczekaj na załadowanie profilu użytkownika.");
      return;
    }

    // 2. Wyczyść nazwę z polskich znaków (tak samo jak w loadProfilePicture)
    const cleanUsername = currentUsername
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/ł/g, "l")
      .replace(/Ł/g, "L");

    // 3. Wybierz plik
    const [fileHandle] = await window.showOpenFilePicker(pickerOpts);
    const file = await fileHandle.getFile();

    const filePath = `PFP/${cleanUsername}.png`;

    // 4. Wyślij i nadpisz w Supabase
    const { error: uploadError } = await supabase.storage
      .from('Data')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: true,
        contentType: file.type
      });

    if (uploadError) {
      throw uploadError;
    }

    // 5. Pobierz nowy URL z timestampem i od razu podmień obrazek na stronie
    const { data: urlData } = supabase.storage
      .from('Data')
      .getPublicUrl(filePath);

    const freshPublicUrl = `${urlData.publicUrl}?t=${new Date().getTime()}`;

    pfpCache.set(currentUsername, freshPublicUrl); // Zaktualizuj cache
    pfp.src = freshPublicUrl; // Podmień widoczny awatar na stronie

    showMessage("Awatar został zaktualizowany!");

  } catch (err) {
    if (err.name !== 'AbortError') {
      console.error('Błąd podczas zmiany awatara:', err);
      showMessage("Błąd podczas zmiany awatara: " + err.message);
    }
  }
}

const videoPickerOpts = {
  types: [
    {
      description: 'Wideo',
      accept: {
        'video/*': ['.mp4', '.webm', '.mov'],
      },
    },
  ],
  excludeAcceptAllOption: true,
  multiple: false,
};


(function initAddVideoPopup() {

    // Znajdź istniejący przycisk
    const openButton = document.getElementById("add");

    if (!openButton) {
        console.error("Nie znaleziono przycisku #add-video");
        return;
    }

    // STYLE POPUPU
    const style = document.createElement("style");

    style.textContent = `
        #add-video-popup {
            position: fixed;
            inset: 0;
            z-index: 99999;
            background: rgba(0,0,0,.8);
            display: none;
            align-items: center;
            justify-content: center;
            padding: 20px;
            box-sizing: border-box;
        }

        #add-video-popup .popup-content {
            position: relative;
            background: #181818;
            color: white;
            width: 100%;
            max-width: 420px;
            padding: 28px;
            border-radius: 18px;
            display: flex;
            flex-direction: column;
            gap: 15px;
            box-sizing: border-box;
        }

        #add-video-popup input {
            padding: 12px;
            border-radius: 8px;
            border: 1px solid #444;
            background: #292929;
            color: white;
            width: 100%;
            box-sizing: border-box;
        }

        #add-video-popup button {
            padding: 12px;
            border: none;
            border-radius: 8px;
            cursor: pointer;
        }

        #add-video-popup .close-popup {
            position: absolute;
            top: 10px;
            right: 12px;
            background: transparent;
            color: white;
            font-size: 22px;
        }

        #add-video-popup .publish-video {
            background: white;
            color: black;
            font-weight: bold;
        }

        #add-video-popup .publish-video:disabled {
            opacity: .5;
            cursor: not-allowed;
        }

        #add-video-popup .upload-message {
            font-size: 14px;
        }
    `;

    document.head.appendChild(style);


    // TWORZENIE POPUPU

    const popup = document.createElement("div");
    popup.id = "add-video-popup";

    popup.innerHTML = `
        <div class="popup-content">

            <button class="close-popup" type="button">✕</button>

            <h2>Dodaj video</h2>

            <label for="popup-video-title">Tytuł filmu</label>

            <input
                id="popup-video-title"
                type="text"
                placeholder="Wpisz tytuł filmu..."
                maxlength="150"
            >

            <label for="popup-video-file">Wybierz film</label>

            <input
                id="popup-video-file"
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
            >

            <button class="publish-video" type="button">
                Opublikuj film
            </button>

            <div class="upload-message"></div>

        </div>
    `;

    document.body.appendChild(popup);


    // ELEMENTY POPUPU

    const closeButton = popup.querySelector(".close-popup");
    const publishButton = popup.querySelector(".publish-video");
    const titleInput = popup.querySelector("#popup-video-title");
    const fileInput = popup.querySelector("#popup-video-file");
    const message = popup.querySelector(".upload-message");


    // OTWIERANIE

    openButton.addEventListener("click", event => {
        event.preventDefault();

        popup.style.display = "flex";
        message.textContent = "";
    });


    // ZAMYKANIE

    function closePopup() {
        popup.style.display = "none";
    }

    closeButton.addEventListener("click", closePopup);

    popup.addEventListener("click", event => {
        if (event.target === popup) {
            closePopup();
        }
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && popup.style.display === "flex") {
            closePopup();
        }
    });


    // PRZESYŁANIE FILMU

    publishButton.addEventListener("click", async () => {

        const file = fileInput.files[0];
        const videoTitle = titleInput.value.trim();

        if (!videoTitle) {
            message.textContent = "Wpisz tytuł filmu!";
            return;
        }

        if (!file) {
            message.textContent = "Wybierz film!";
            return;
        }

        if (!file.type.startsWith("video/")) {
            message.textContent = "Wybrany plik nie jest filmem!";
            return;
        }

        publishButton.disabled = true;
        message.textContent = "Przesyłanie filmu...";

        let fileName = null;
        let uploaded = false;

        try {

            // Sprawdzenie użytkownika

            const {
                data: { user },
                error: userError
            } = await supabase.auth.getUser();

            if (userError) throw userError;

            if (!user || !currentUsername) {
                throw new Error("Musisz być zalogowany!");
            }


            // Unikalna nazwa pliku

            const extension = file.name.split(".").pop().toLowerCase();

            fileName = `${crypto.randomUUID()}.${extension}`;


            // WYSYŁANIE DO STORAGE

            const { error: uploadError } = await supabase.storage
                .from("Videos")
                .upload(fileName, file, {
                    upsert: false,
                    contentType: file.type
                });

            if (uploadError) throw uploadError;

            uploaded = true;


            // ZAPIS DO TABELI VIDEOS

            const { error: insertError } = await supabase
                .from("videos")
                .insert({
                    vid_name: fileName,
                    data: new Date().toISOString(),
                    kto_wyslal: currentUsername,
                    title: videoTitle
                });

            if (insertError) throw insertError;


            // SUKCES

            message.textContent = "Film został dodany!";

            titleInput.value = "";
            fileInput.value = "";

            console.log("Film został zapisany w Supabase.");

            setTimeout(() => {
                closePopup();
                message.textContent = "";
            }, 1200);


        } catch (error) {

            console.error("Błąd dodawania filmu:", error);

            message.textContent =
                "Nie udało się dodać filmu: " + error.message;

            // Sprzątanie pliku, jeśli rekord nie został zapisany

            if (uploaded && fileName) {
                const { error: removeError } = await supabase.storage
                    .from("Videos")
                    .remove([fileName]);

                if (removeError) {
                    console.error("Błąd usuwania pliku:", removeError);
                }
            }

        } finally {
            publishButton.disabled = false;
        }

    });

})();



initialize();