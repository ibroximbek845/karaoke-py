import { createClient } from "https://esm.sh/@supabase/supabase-js@2.102.0";

(() => {
  const url = window.VIBESTUDIO_SUPABASE_URL;
  const key = window.VIBESTUDIO_SUPABASE_ANON_KEY;
  const $ = (id) => document.getElementById(id);
  const modal = $("vsProfileModal");
  if (!modal) return;

  let supabase = null;
  let currentUser = null;
  let currentProfile = null;
  let viewingProfileId = null;

  const fallbackAvatar = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#252d3b"/><circle cx="50" cy="37" r="19" fill="#9ca3af"/><path d="M15 95c3-23 17-34 35-34s32 11 35 34" fill="#9ca3af"/></svg>');
  const setStatus = (message, isError = false) => {
    const node = $("vsStatus");
    if (node) {
      node.textContent = message || "";
      node.style.color = isError ? "#fda4af" : "#86efac";
    }
  };
  const show = () => modal.classList.add("open");
  const hide = () => modal.classList.remove("open");
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const initials = (name) => (name || "V").trim().slice(0,1).toUpperCase();

  function setSignedOutView() {
    $("vsAuthView").classList.remove("vs-hidden");
    $("vsProfileView").classList.add("vs-hidden");
    $("vsGoogleBtn").disabled = false;
    $("vsAccountLabel").textContent = "Kirish";
    $("vsAccountAvatar").src = fallbackAvatar;
  }

  function setSignedInButton(profile) {
    $("vsAccountLabel").textContent = profile?.display_name || currentUser?.email?.split("@")[0] || "Profil";
    $("vsAccountAvatar").src = profile?.avatar_url || currentUser?.user_metadata?.picture || fallbackAvatar;
  }

  async function ensureProfile() {
    if (!currentUser) return null;
    let { data, error } = await supabase.from("profiles").select("*").eq("id", currentUser.id).maybeSingle();
    if (error) throw error;
    if (!data) {
      const fallbackName = currentUser.user_metadata?.name || currentUser.email?.split("@")[0] || "Creator";
      const { error: insertError } = await supabase.from("profiles").insert({
        id: currentUser.id,
        display_name: fallbackName,
        username: fallbackName.toLowerCase().replace(/[^a-z0-9_]/g, "") + "_" + currentUser.id.slice(0,5)
      });
      if (insertError) throw insertError;
      ({ data, error } = await supabase.from("profiles").select("*").eq("id", currentUser.id).single());
      if (error) throw error;
    }
    return data;
  }

  async function loadStats(profileId) {
    const [followers, following, likes] = await Promise.all([
      supabase.from("follows").select("*", { count:"exact", head:true }).eq("following_id", profileId),
      supabase.from("follows").select("*", { count:"exact", head:true }).eq("follower_id", profileId),
      supabase.from("profile_likes").select("*", { count:"exact", head:true }).eq("profile_id", profileId)
    ]);
    if (followers.error || following.error || likes.error) throw followers.error || following.error || likes.error;
    $("vsFollowers").textContent = followers.count ?? 0;
    $("vsFollowing").textContent = following.count ?? 0;
    $("vsLikes").textContent = likes.count ?? 0;
  }

  async function renderProfile(profileId = currentUser?.id) {
    if (!profileId) return;
    viewingProfileId = profileId;
    const { data, error } = await supabase.from("profiles").select("*").eq("id", profileId).single();
    if (error) throw error;
    const isOwn = currentUser?.id === profileId;
    $("vsAuthView").classList.add("vs-hidden");
    $("vsProfileView").classList.remove("vs-hidden");
    $("vsDisplayName").textContent = data.display_name || "Creator";
    $("vsUsername").textContent = "@" + (data.username || "creator");
    $("vsBio").textContent = data.bio || "Hali bio yozilmagan.";
    $("vsAvatarPreview").src = data.avatar_url || fallbackAvatar;
    $("vsEditProfile").classList.toggle("vs-hidden", !isOwn);
    $("vsFollowBtn").classList.toggle("vs-hidden", isOwn);
    $("vsLikeProfileBtn").classList.toggle("vs-hidden", isOwn);
    $("vsEditFields").classList.add("vs-hidden");
    await loadStats(profileId);
    if (!isOwn && currentUser) {
      const { data: followed } = await supabase.from("follows").select("follower_id").eq("follower_id", currentUser.id).eq("following_id", profileId).maybeSingle();
      $("vsFollowBtn").textContent = followed ? "Obunani bekor qilish" : "Obuna bo‘lish";
      const { data: liked } = await supabase.from("profile_likes").select("liker_id").eq("liker_id", currentUser.id).eq("profile_id", profileId).maybeSingle();
      $("vsLikeProfileBtn").textContent = liked ? "♥ Layk qo‘yilgan" : "♡ Layk";
    }
    setSignedInButton(currentProfile || data);
  }

  async function refreshSession() {
    const { data: { session } } = await supabase.auth.getSession();
    currentUser = session?.user || null;
    if (currentUser) {
      currentProfile = await ensureProfile();
      setSignedInButton(currentProfile);
    } else {
      currentProfile = null;
      setSignedOutView();
    }
  }

  async function start() {
    if (!url || !key || url.includes("YOUR_") || key.includes("YOUR_")) {
      $("vsConfigWarning").classList.remove("vs-hidden");
      setSignedOutView();
      return;
    }
    supabase = createClient(url, key);
    await refreshSession();
    supabase.auth.onAuthStateChange((_event, session) => {
      currentUser = session?.user || null;
      setTimeout(async () => {
        try {
          if (currentUser) {
            currentProfile = await ensureProfile();
            setSignedInButton(currentProfile);
            await renderProfile(currentUser.id);
          } else {
            currentProfile = null;
            setSignedOutView();
          }
        } catch (error) { setStatus(error.message, true); }
      }, 0);
    });
  }

  $("vsAccountBtn").addEventListener("click", async () => {
    show();
    try {
      if (supabase && currentUser) await renderProfile(currentUser.id);
      else setSignedOutView();
    } catch (error) { setStatus(error.message, true); }
  });
  $("vsCloseModal").addEventListener("click", hide);
  modal.addEventListener("click", (event) => { if (event.target === modal) hide(); });

  $("vsGoogleBtn").addEventListener("click", async () => {
    if (!supabase) return setStatus("Avval Supabase sozlamalarini to‘ldirish kerak.", true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider:"google",
      options:{ redirectTo: window.location.href.split("#")[0] }
    });
    if (error) setStatus(error.message, true);
  });

  $("vsSendCodeBtn").addEventListener("click", async () => {
    if (!supabase) return setStatus("Avval Supabase sozlamalarini to‘ldirish kerak.", true);
    const email = $("vsEmail").value.trim();
    if (!email) return setStatus("Gmail manzilingizni kiriting.", true);
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options:{ shouldCreateUser:true, data:{ name: email.split("@")[0] } }
    });
    if (error) return setStatus(error.message, true);
    $("vsOtpArea").classList.remove("vs-hidden");
    setStatus("Emailga 6 xonali kod yuborildi. Kodni kiriting.");
  });

  $("vsVerifyCodeBtn").addEventListener("click", async () => {
    const email = $("vsEmail").value.trim();
    const token = $("vsOtp").value.trim();
    if (!email || !/^\d{6}$/.test(token)) return setStatus("Email va 6 xonali kodni to‘g‘ri kiriting.", true);
    const { error } = await supabase.auth.verifyOtp({ email, token, type:"email" });
    if (error) return setStatus(error.message, true);
    setStatus("Email tasdiqlandi!");
  });

  $("vsEditProfile").addEventListener("click", () => {
    $("vsEditFields").classList.toggle("vs-hidden");
    $("vsNameInput").value = currentProfile?.display_name || "";
    $("vsUsernameInput").value = currentProfile?.username || "";
    $("vsBioInput").value = currentProfile?.bio || "";
  });

  $("vsSaveProfile").addEventListener("click", async () => {
    if (!currentUser || viewingProfileId !== currentUser.id) return;
    const username = $("vsUsernameInput").value.trim().toLowerCase().replace(/^@/, "");
    if (!/^[a-z0-9_]{3,24}$/.test(username)) return setStatus("Username 3–24 belgi: faqat a-z, 0-9 va _", true);
    const updates = {
      display_name: $("vsNameInput").value.trim().slice(0,40) || "Creator",
      username,
      bio: $("vsBioInput").value.trim().slice(0,160),
      updated_at: new Date().toISOString()
    };
    const { data, error } = await supabase.from("profiles").update(updates).eq("id", currentUser.id).select().single();
    if (error) return setStatus(error.message.includes("duplicate") ? "Bu username band. Boshqasini tanlang." : error.message, true);
    currentProfile = data;
    await renderProfile(currentUser.id);
    setStatus("Profil saqlandi.");
  });

  $("vsAvatarInput").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file || !currentUser) return;
    if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size > 2*1024*1024) {
      event.target.value = "";
      return setStatus("PNG/JPG/WEBP rasm tanlang (maksimum 2 MB).", true);
    }
    const ext = file.type.split("/")[1].replace("jpeg","jpg");
    const path = currentUser.id + "/avatar." + ext;
    const { error: uploadError } = await supabase.storage.from("profile-avatars").upload(path, file, { upsert:true, contentType:file.type });
    if (uploadError) return setStatus(uploadError.message, true);
    const { data } = supabase.storage.from("profile-avatars").getPublicUrl(path);
    const avatar_url = data.publicUrl + "?v=" + Date.now();
    const { error } = await supabase.from("profiles").update({ avatar_url }).eq("id", currentUser.id);
    if (error) return setStatus(error.message, true);
    currentProfile.avatar_url = avatar_url;
    $("vsAvatarPreview").src = avatar_url;
    setSignedInButton(currentProfile);
    setStatus("Profil rasmi yangilandi.");
  });

  $("vsFollowBtn").addEventListener("click", async () => {
    if (!currentUser) return setStatus("Obuna bo‘lish uchun avval tizimga kiring.", true);
    const { data: existing } = await supabase.from("follows").select("follower_id").eq("follower_id", currentUser.id).eq("following_id", viewingProfileId).maybeSingle();
    const result = existing
      ? await supabase.from("follows").delete().eq("follower_id", currentUser.id).eq("following_id", viewingProfileId)
      : await supabase.from("follows").insert({ follower_id:currentUser.id, following_id:viewingProfileId });
    if (result.error) return setStatus(result.error.message, true);
    await renderProfile(viewingProfileId);
  });

  $("vsLikeProfileBtn").addEventListener("click", async () => {
    if (!currentUser) return setStatus("Layk qo‘yish uchun avval tizimga kiring.", true);
    const { data: existing } = await supabase.from("profile_likes").select("liker_id").eq("liker_id", currentUser.id).eq("profile_id", viewingProfileId).maybeSingle();
    const result = existing
      ? await supabase.from("profile_likes").delete().eq("liker_id", currentUser.id).eq("profile_id", viewingProfileId)
      : await supabase.from("profile_likes").insert({ liker_id:currentUser.id, profile_id:viewingProfileId });
    if (result.error) return setStatus(result.error.message, true);
    await renderProfile(viewingProfileId);
  });

  $("vsSignOutBtn").addEventListener("click", async () => {
    const { error } = await supabase.auth.signOut();
    if (error) return setStatus(error.message, true);
    setSignedOutView();
  });

  $("vsSearchBtn").addEventListener("click", async () => {
    const term = $("vsSearchInput").value.trim().replace(/^@/, "");
    if (!term) return;
    const { data, error } = await supabase.from("profiles").select("id,username,display_name,avatar_url").ilike("username", term).limit(1);
    if (error) return setStatus(error.message, true);
    if (!data?.length) return setStatus("Bunday username topilmadi.", true);
    await renderProfile(data[0].id);
  });

  start().catch(error => setStatus(error.message, true));
})();
