import { createClient } from "https://esm.sh/@supabase/supabase-js@2.102.0";
(() => {
  const $ = id => document.getElementById(id);
  const url = window.VIBESTUDIO_SUPABASE_URL, key = window.VIBESTUDIO_SUPABASE_ANON_KEY;
  const fallbackAvatar = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#252d3b"/><circle cx="50" cy="37" r="19" fill="#9ca3af"/><path d="M15 95c3-23 17-34 35-34s32 11 35 34" fill="#9ca3af"/></svg>');
  let supabase=null, currentUser=null, currentProfile=null, viewingProfileId=null, pendingEmail="";
  const status=(message,error=false)=>{const n=$("vsProfileView").classList.contains("vs-hidden")?$("vsStatus"):$("vsProfileStatus");if(n){n.textContent=message||"";n.style.color=error?"#fda4af":"#86efac";}};
  const profileMode=on=>{document.body.classList.toggle("vs-profile-mode",on);$("vsProfileNav").classList.toggle("active",on);$("vsHomeNav").classList.toggle("active",!on);window.scrollTo({top:0,behavior:"instant"});};
  const authTab=signup=>{$("vsLoginForm").classList.toggle("vs-hidden",signup);$("vsSignupForm").classList.toggle("vs-hidden",!signup);$("vsOtpArea").classList.add("vs-hidden");$("vsShowLogin").classList.toggle("active",!signup);$("vsShowSignup").classList.toggle("active",signup);status("");};
  const signedOut=()=>{$("vsAuthView").classList.remove("vs-hidden");$("vsProfileView").classList.add("vs-hidden");$("vsAccountLabel").textContent="Kirish";$("vsAccountAvatar").src=fallbackAvatar;authTab(false);};
  const signedInButton=p=>{$("vsAccountLabel").textContent=p?.display_name||currentUser?.email?.split("@")[0]||"Profil";$("vsAccountAvatar").src=p?.avatar_url||fallbackAvatar;};
  async function ensureProfile(){
    if(!currentUser)return null;
    let {data,error}=await supabase.from("profiles").select("*").eq("id",currentUser.id).maybeSingle();if(error)throw error;
    if(!data){const meta=currentUser.user_metadata||{},name=meta.display_name||meta.name||currentUser.email.split("@")[0],username=meta.username||("creator_"+currentUser.id.slice(0,6));const ins=await supabase.from("profiles").insert({id:currentUser.id,display_name:name,username});if(ins.error)throw ins.error;({data,error}=await supabase.from("profiles").select("*").eq("id",currentUser.id).single());if(error)throw error;}
    return data;
  }
  async function loadStats(id){
    const [a,b,c]=await Promise.all([supabase.from("follows").select("*",{count:"exact",head:true}).eq("following_id",id),supabase.from("follows").select("*",{count:"exact",head:true}).eq("follower_id",id),supabase.from("profile_likes").select("*",{count:"exact",head:true}).eq("profile_id",id)]);
    if(a.error||b.error||c.error)throw a.error||b.error||c.error;
    $("vsFollowers").textContent=a.count??0;$("vsFollowing").textContent=b.count??0;$("vsLikes").textContent=c.count??0;
  }
  async function renderProfile(id=currentUser?.id){
    if(!id)return;
    viewingProfileId=id;
    const {data,error}=await supabase.from("profiles").select("*").eq("id",id).single();if(error)throw error;
    const own=currentUser?.id===id;
    $("vsAuthView").classList.add("vs-hidden");$("vsProfileView").classList.remove("vs-hidden");
    $("vsDisplayName").textContent=data.display_name||"Creator";$("vsUsername").textContent="@"+(data.username||"creator");$("vsBio").textContent=data.bio||"Hali bio yozilmagan."; $("vsAvatarPreview").src=data.avatar_url||fallbackAvatar;
    $("vsEditProfile").classList.toggle("vs-hidden",!own);$("vsFollowBtn").classList.toggle("vs-hidden",own||!currentUser);$("vsLikeProfileBtn").classList.toggle("vs-hidden",own||!currentUser);$("vsEditFields").classList.add("vs-hidden");
    await loadStats(id);
    if(!own&&currentUser){const [f,l]=await Promise.all([supabase.from("follows").select("follower_id").eq("follower_id",currentUser.id).eq("following_id",id).maybeSingle(),supabase.from("profile_likes").select("liker_id").eq("liker_id",currentUser.id).eq("profile_id",id).maybeSingle()]);$("vsFollowBtn").textContent=f.data?"Obunani bekor qilish":"Obuna bo‘lish";$("vsLikeProfileBtn").textContent=l.data?"♥ Layk qo‘yilgan":"♡ Layk";}
    if(own)currentProfile=data;signedInButton(currentProfile||data);
  }
  async function refresh(){const {data:{session}}=await supabase.auth.getSession();currentUser=session?.user||null;if(currentUser){currentProfile=await ensureProfile();signedInButton(currentProfile);await renderProfile(currentUser.id);}else{currentProfile=null;signedOut();}}
  async function start(){
    if(!url||!key){$("vsConfigWarning").classList.remove("vs-hidden");return;}
    supabase=createClient(url,key);await refresh();
    supabase.auth.onAuthStateChange((_event,session)=>{currentUser=session?.user||null;setTimeout(async()=>{try{if(currentUser){currentProfile=await ensureProfile();signedInButton(currentProfile);await renderProfile(currentUser.id);}else{currentProfile=null;signedOut();}}catch(e){status(e.message,true);}},0);});
  }
  $("vsAccountBtn").addEventListener("click",()=>{profileMode(true);if(currentUser)renderProfile(currentUser.id).catch(e=>status(e.message,true));});
  $("vsHomeNav").addEventListener("click",()=>profileMode(false));
  $("vsProfileNav").addEventListener("click",()=>{profileMode(true);if(currentUser)renderProfile(currentUser.id).catch(e=>status(e.message,true));});
  $("vsShowLogin").addEventListener("click",()=>authTab(false));$("vsShowSignup").addEventListener("click",()=>authTab(true));$("vsInlineSignup").addEventListener("click",()=>authTab(true));$("vsInlineLogin").addEventListener("click",()=>authTab(false));
  document.querySelectorAll("[data-toggle-password]").forEach(btn=>btn.addEventListener("click",()=>{const input=$(btn.dataset.togglePassword);const reveal=input.type==="password";input.type=reveal?"text":"password";btn.textContent=reveal?"◌":"◉";btn.setAttribute("aria-label",reveal?"Parolni yashirish":"Parolni ko‘rsatish");}));
  $("vsLoginBtn").addEventListener("click",async()=>{
    if(!supabase)return status("Supabase sozlanmagan.",true);
    const email=$("vsEmail").value.trim(),password=$("vsPassword").value;if(!email||!password)return status("Email va parolni kiriting.",true);
    const {error}=await supabase.auth.signInWithPassword({email,password});if(error)return status(error.message,true);
    status("Muvaffaqiyatli kirdingiz.");profileMode(true);
  });
  $("vsSignupBtn").addEventListener("click",async()=>{
    if(!supabase)return status("Supabase sozlanmagan.",true);
    const email=$("vsSignupEmail").value.trim(),password=$("vsSignupPassword").value,name=$("vsSignupName").value.trim(),username=$("vsSignupUsername").value.trim().toLowerCase().replace(/^@/,"");
    if(!email||!name||!username||!password)return status("Barcha maydonlarni to‘ldiring.",true);
    if(password.length<8)return status("Parol kamida 8 belgidan iborat bo‘lsin.",true);
    if(!/^[a-z0-9_]{3,24}$/.test(username))return status("Username 3–24 belgi: a-z, 0-9 va _",true);
    const {data,error}=await supabase.auth.signUp({email,password,options:{data:{name,display_name:name,username}}});if(error)return status(error.message,true);
    pendingEmail=email;
    if(!data.session){$("vsOtpArea").classList.remove("vs-hidden");status("Tasdiqlash xati yuborildi. Emailingizni tekshiring.");}
    else{currentUser=data.user;currentProfile=await ensureProfile();const upd=await supabase.from("profiles").update({display_name:name,username}).eq("id",currentUser.id);if(upd.error)return status(upd.error.message,true);currentProfile=await ensureProfile();await renderProfile(currentUser.id);status("Hisobingiz yaratildi!");}
  });
  $("vsVerifyOtp").addEventListener("click",async()=>{
    const token=$("vsOtp").value.trim();if(!pendingEmail||!token)return status("Emailga kelgan kodni kiriting.",true);
    const {data,error}=await supabase.auth.verifyOtp({email:pendingEmail,token,type:"signup"});if(error)return status(error.message,true);
    currentUser=data.user;const name=$("vsSignupName").value.trim(),username=$("vsSignupUsername").value.trim().toLowerCase().replace(/^@/,"");
    const upd=await supabase.from("profiles").update({display_name:name,username}).eq("id",currentUser.id);if(upd.error)return status(upd.error.message,true);
    currentProfile=await ensureProfile();await renderProfile(currentUser.id);$("vsOtpArea").classList.add("vs-hidden");status("Email tasdiqlandi. Xush kelibsiz!");
  });
  $("vsEditProfile").addEventListener("click",()=>{$("vsEditFields").classList.toggle("vs-hidden");$("vsNameInput").value=currentProfile?.display_name||"";$("vsUsernameInput").value=currentProfile?.username||"";$("vsBioInput").value=currentProfile?.bio||"";});
  $("vsSaveProfile").addEventListener("click",async()=>{
    if(!currentUser||viewingProfileId!==currentUser.id)return;
    const username=$("vsUsernameInput").value.trim().toLowerCase().replace(/^@/,"");if(!/^[a-z0-9_]{3,24}$/.test(username))return status("Username 3–24 belgi: a-z, 0-9 va _",true);
    const updates={display_name:$("vsNameInput").value.trim().slice(0,40)||"Creator",username,bio:$("vsBioInput").value.trim().slice(0,160),updated_at:new Date().toISOString()};
    const {data,error}=await supabase.from("profiles").update(updates).eq("id",currentUser.id).select().single();if(error)return status(error.message.includes("duplicate")?"Bu username band. Boshqasini tanlang.":error.message,true);
    currentProfile=data;await renderProfile(currentUser.id);status("Profil saqlandi.");
  });
  $("vsAvatarInput").addEventListener("change",async e=>{
    const file=e.target.files?.[0];if(!file||!currentUser)return;
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>2*1024*1024){e.target.value="";return status("PNG/JPG/WEBP rasm tanlang (maksimum 2 MB).",true);}
    const ext=file.type.split("/")[1].replace("jpeg","jpg"),path=currentUser.id+"/avatar."+ext;
    const {error}=await supabase.storage.from("profile-avatars").upload(path,file,{upsert:true,contentType:file.type});if(error)return status(error.message,true);
    const {data}=supabase.storage.from("profile-avatars").getPublicUrl(path),avatar_url=data.publicUrl+"?v="+Date.now();
    const upd=await supabase.from("profiles").update({avatar_url}).eq("id",currentUser.id);if(upd.error)return status(upd.error.message,true);
    currentProfile.avatar_url=avatar_url;$("vsAvatarPreview").src=avatar_url;signedInButton(currentProfile);status("Profil rasmi yangilandi.");
  });
  $("vsFollowBtn").addEventListener("click",async()=>{
    if(!currentUser)return status("Obuna bo‘lish uchun avval kiring.",true);
    const {data,error}=await supabase.from("follows").select("follower_id").eq("follower_id",currentUser.id).eq("following_id",viewingProfileId).maybeSingle();if(error)return status(error.message,true);
    const r=data?await supabase.from("follows").delete().eq("follower_id",currentUser.id).eq("following_id",viewingProfileId):await supabase.from("follows").insert({follower_id:currentUser.id,following_id:viewingProfileId});if(r.error)return status(r.error.message,true);await renderProfile(viewingProfileId);
  });
  $("vsLikeProfileBtn").addEventListener("click",async()=>{
    if(!currentUser)return status("Layk uchun avval kiring.",true);
    const {data,error}=await supabase.from("profile_likes").select("liker_id").eq("liker_id",currentUser.id).eq("profile_id",viewingProfileId).maybeSingle();if(error)return status(error.message,true);
    const r=data?await supabase.from("profile_likes").delete().eq("liker_id",currentUser.id).eq("profile_id",viewingProfileId):await supabase.from("profile_likes").insert({liker_id:currentUser.id,profile_id:viewingProfileId});if(r.error)return status(r.error.message,true);await renderProfile(viewingProfileId);
  });
  $("vsSignOutBtn").addEventListener("click",async()=>{const {error}=await supabase.auth.signOut();if(error)return status(error.message,true);signedOut();status("Akkauntdan chiqdingiz.");});
  $("vsSearchBtn").addEventListener("click",async()=>{const term=$("vsSearchInput").value.trim().replace(/^@/,"");if(!term)return;const {data,error}=await supabase.from("profiles").select("id").eq("username",term).maybeSingle();if(error)return status(error.message,true);if(!data)return status("Bunday username topilmadi.",true);await renderProfile(data.id);});
  start().catch(e=>status(e.message,true));
})();