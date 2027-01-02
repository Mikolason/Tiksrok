
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabase = createClient(
  "https://bkuvgnlvcxiqhjqhbutu.supabase.co",
  "sb_publishable_g833eL2keXIt_1asJVqxow_vxBeQUwr"
);

const message = document.getElementById("message");

function showMessage(text) {
  message.textContent = text;
}

function goToHome() {
  showMessage("Zalogowano pomyślnie!");
  setTimeout(() => {
    window.location.href = "index.html";
  }, 900);
}

function validUsername(username) {
  return /^[\p{L}\p{N}_.-]{3,24}$/u.test(username);
}

async function saveProfile(user, username) {
  const { data: existing, error: checkError } = await supabase
    .from("profiles")
    .select("id")
    .ilike("username", username)
    .neq("id", user.id)
    .maybeSingle();

  if (checkError) throw checkError;

  if (existing) {
    throw new Error("Ta nazwa użytkownika jest już zajęta!");
  }

  const { error } = await supabase
    .from("profiles")
    .upsert({
      id: user.id,
      username: username
    }, {
      onConflict: "id"
    });

  if (error) {
    if (error.code === "23505") {
      throw new Error("Ta nazwa użytkownika jest już zajęta!");
    }
    throw error;
  }
}

// LOGOWANIE

document.getElementById("login-form").addEventListener("submit", async event => {
  event.preventDefault();

  showMessage("Logowanie...");

  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    showMessage("Błąd logowania: " + error.message);
    return;
  }

  try {
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("username")
      .eq("id", data.user.id)
      .maybeSingle();

    if (profileError) throw profileError;

    // Dla kont utworzonych z potwierdzeniem e-maila:
    // nazwa jest odczytywana z metadanych rejestracji.
    if (!profile?.username) {
      const savedUsername = data.user.user_metadata?.username;

      if (!savedUsername) {
        showMessage("Nie znaleziono nazwy profilu. Skontaktuj się z administratorem.");
        return;
      }

      await saveProfile(data.user, savedUsername);
    }

    goToHome();

  } catch (error) {
    showMessage(error.message || "Nie udało się wczytać profilu.");
  }
});

// REJESTRACJA

document.getElementById("register-form").addEventListener("submit", async event => {
  event.preventDefault();

  showMessage("Tworzenie konta...");

  const username = document
    .getElementById("register-username")
    .value.trim();

  const email = document
    .getElementById("register-email")
    .value.trim();

  const password = document
    .getElementById("register-password")
    .value;

  if (!validUsername(username)) {
    showMessage("Nazwa musi mieć 3–24 znaki. Dozwolone: litery, cyfry, _, . i -.");
    return;
  }

  try {
    const { data: existing, error: checkError } = await supabase
      .from("profiles")
      .select("id")
      .ilike("username", username)
      .maybeSingle();

    if (checkError) throw checkError;

    if (existing) {
      showMessage("Ta nazwa użytkownika jest już zajęta!");
      return;
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          username: username
        }
      }
    });

    if (error) throw error;

    if (data.session && data.user) {
      await saveProfile(data.user, username);
      goToHome();
    } else {
      showMessage(
        "Konto utworzone! Potwierdź adres e-mail, a następnie zaloguj się."
      );
    }

  } catch (error) {
    showMessage(error.message || "Nie udało się utworzyć konta.");
  }
});
