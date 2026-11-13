// =====================================================================
// THE SCREEN CODE (the "frontend")
//
// It NEVER decides who wins. It asks the Engine what happened, then SHOWS it:
// moving the health bars, swapping the character pictures, and writing the
// battle log.
//
// The ids used here (hero-hp, monster-hp, attack-btn, battle-log, result)
// are the same names you gave your HTML elements in Week 5.
// =====================================================================

const FULL_HP = 100;

// Add ?fast to the web address to run the animations quickly (handy for testing).
const SPEED = new URLSearchParams(window.location.search).has("fast") ? 0.05 : 1;

// A tiny helper: find an element by its id.
const $ = (id) => document.getElementById(id);

// A pause: await sleep(500) waits half a second.
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms * SPEED));

// The pictures for each pose
const PICS = {
  hero:    { idle: "images/hero.gif",    attack: "images/hero_attack.gif",    hurt: "images/hero_hurt.gif" },
  monster: { idle: "images/monster.gif", attack: "images/monster_attack.gif", hurt: "images/monster_hurt.gif" },
};

// Load every picture once, so the animations don't flicker
Object.values(PICS).forEach((poses) => {
  Object.values(poses).forEach((src) => { new Image().src = src; });
});

let settings = { heroName: "Byte", difficulty: "normal", monsterName: "Bugzilla" };
let state = null;      // the latest game state from the engine
let busy = false;      // true while an animation is playing (buttons are off)


// ---------------------------------------------------------------------
// SCREENS
// ---------------------------------------------------------------------
function showScreen(id) {
  document.querySelectorAll(".screen").forEach((screen) => {
    screen.classList.toggle("hidden", screen.id !== id);
  });
}


// ---------------------------------------------------------------------
// WIN / LOSS RECORD (saved in the browser, so it is still there tomorrow)
// ---------------------------------------------------------------------
function loadRecord() {
  try {
    return JSON.parse(localStorage.getItem("arena-record")) || { wins: 0, losses: 0 };
  } catch (error) {
    return { wins: 0, losses: 0 };
  }
}

function saveRecord(record) {
  try {
    localStorage.setItem("arena-record", JSON.stringify(record));
  } catch (error) {
    // Some browsers block saving. The game still works without it.
  }
}

function showRecord() {
  const record = loadRecord();
  $("record").textContent = "Wins: " + record.wins + "   Losses: " + record.losses;
}


// ---------------------------------------------------------------------
// SMALL "SHOW IT" HELPERS
// ---------------------------------------------------------------------
// side is "hero" or "monster"

function setHp(side, hp) {
  $(side + "-hp").textContent = hp;                       // the number
  const percent = (hp / FULL_HP) * 100;
  const bar = $(side + "-bar");
  bar.style.width = percent + "%";                        // the bar
  bar.classList.remove("hp-high", "hp-mid", "hp-low");    // the color
  if (percent > 50) {
    bar.classList.add("hp-high");
  } else if (percent > 25) {
    bar.classList.add("hp-mid");
  } else {
    bar.classList.add("hp-low");
  }
  bar.parentElement.setAttribute("aria-valuenow", hp);
}

function setPose(side, pose) {
  $(side + "-img").src = PICS[side][pose];
}

function announce(text) {
  $("announce").textContent = text;
}

function addLog(text, kind) {
  const item = document.createElement("li");
  item.textContent = text;                                // textContent is safe: no HTML tricks
  if (kind) {
    item.className = kind;
  }
  const log = $("battle-log");
  log.appendChild(item);
  log.scrollTop = log.scrollHeight;                       // keep the newest line in view
}

// A floating number that rises and fades (the CSS does the animation)
function popup(side, text, kind) {
  const bubble = document.createElement("span");
  bubble.className = "popup " + kind;
  bubble.textContent = text;
  $(side + "-stage").appendChild(bubble);
  setTimeout(() => bubble.remove(), 1200);
}

// Add a CSS class for a moment, then take it away again
function flash(element, className, ms) {
  element.classList.add(className);
  setTimeout(() => element.classList.remove(className), ms);
}

function setButtons(enabled) {
  ["attack-btn", "heal-btn", "defend-btn"].forEach((id) => {
    $(id).disabled = !enabled;
  });
}


// ---------------------------------------------------------------------
// PLAYING ONE EVENT (one thing that happened during a turn)
// ---------------------------------------------------------------------
async function playEvent(event) {
  const names = { hero: state.heroName, monster: state.monsterName };

  if (event.type === "attack") {
    const attacker = event.actor;
    const target = attacker === "hero" ? "monster" : "hero";

    announce(names[attacker] + " attacks!");
    setPose(attacker, "attack");
    $(attacker + "-card").classList.add("lunge-" + attacker);
    await sleep(350);

    setPose(target, "hurt");
    flash($(target + "-card"), "shake", 450);
    setHp(target, event.hp);
    popup(target, (event.crit ? "CRIT! -" : "-") + event.damage, event.crit ? "crit" : "damage");
    if (event.blocked) {
      popup(target, "Blocked!", "block");
    }

    let line = names[attacker] + " hits " + names[target] + " for " + event.damage + ".";
    if (event.crit) {
      line = "CRITICAL HIT! " + line;
    }
    if (event.blocked) {
      line = line + " (The shield blocked half.)";
    }
    addLog(line, event.crit ? "crit" : attacker);
    await sleep(650);

    setPose(attacker, "idle");
    setPose(target, "idle");
    $(attacker + "-card").classList.remove("lunge-" + attacker);

  } else if (event.type === "heal") {
    announce(names[event.actor] + " heals!");
    setHp(event.actor, event.hp);
    popup(event.actor, "+" + event.amount, "heal");
    addLog(names[event.actor] + " heals " + event.amount + " HP.", "heal");
    await sleep(700);

  } else if (event.type === "defend") {
    announce(names.hero + " raises the shield!");
    $("hero-card").classList.add("shielded");
    addLog(names.hero + " raises the shield.", "hero");
    await sleep(600);
  }
}


// ---------------------------------------------------------------------
// ONE TURN: the player clicks a button
// ---------------------------------------------------------------------
async function takeTurn(action) {
  if (busy || !state || state.over) {
    return;
  }
  busy = true;
  setButtons(false);

  try {
    const result = await Engine.turn(action);        // ask the engine (it decides everything)

    for (const event of result.events) {              // then show each thing that happened
      if (event.type !== "end") {
        await playEvent(event);
      }
    }

    state = result.state;
    $("hero-card").classList.remove("shielded");

    if (state.over) {
      await sleep(700);
      endGame();
    } else {
      announce("Your move! Attack, heal, or defend.");
      busy = false;
      setButtons(true);
    }
  } catch (error) {
    announce("Something went wrong: " + error.message);
    busy = false;
    setButtons(true);
  }
}


// ---------------------------------------------------------------------
// START AND END OF A BATTLE
// ---------------------------------------------------------------------
async function startGame() {
  $("start-error").textContent = "";
  try {
    state = await Engine.newGame(settings);
  } catch (error) {
    $("start-error").textContent = error.message;
    return;
  }

  $("battle-log").innerHTML = "";
  $("hero-title").textContent = state.heroName;
  $("monster-title").textContent = state.monsterName;
  setHp("hero", state.heroHp);
  setHp("monster", state.monsterHp);
  setPose("hero", "idle");
  setPose("monster", "idle");
  announce("Your move! Attack, heal, or defend.");
  addLog("The battle begins: " + state.heroName + " vs " + state.monsterName + "!", "system");

  busy = false;
  setButtons(true);
  showScreen("arena-screen");
}

function endGame() {
  const won = state.winner === "hero";
  const record = loadRecord();
  if (won) {
    record.wins += 1;
  } else {
    record.losses += 1;
  }
  saveRecord(record);
  showRecord();

  const card = document.querySelector(".over-card");
  card.classList.toggle("win", won);
  card.classList.toggle("lose", !won);

  $("winner-img").src = won ? PICS.hero.idle : PICS.monster.idle;
  $("winner-img").alt = won ? state.heroName + " the winner" : state.monsterName + " the winner";
  $("result").textContent = won
    ? "You win! " + state.monsterName + " is defeated."
    : "You lose! " + state.heroName + " has fallen.";
  $("summary").textContent = "The battle lasted " + state.turn + " turns.";
  showScreen("game-over-screen");
  $("play-again-btn").focus();
}


// ---------------------------------------------------------------------
// CONNECTING THE PAGE: buttons, the form, and the keyboard
// ---------------------------------------------------------------------
$("start-form").addEventListener("submit", (event) => {
  event.preventDefault();                                  // stop the page from reloading
  settings = {
    heroName: $("hero-name").value.trim() || "Byte",
    difficulty: document.querySelector('input[name="difficulty"]:checked').value,
    monsterName: $("monster-type").value,
  };
  startGame();
});

$("attack-btn").addEventListener("click", () => takeTurn("attack"));
$("heal-btn").addEventListener("click", () => takeTurn("heal"));
$("defend-btn").addEventListener("click", () => takeTurn("defend"));

$("play-again-btn").addEventListener("click", startGame);    // same settings, new battle
$("back-btn").addEventListener("click", () => showScreen("title-screen"));

// Keyboard shortcuts: A = attack, H = heal, D = defend
document.addEventListener("keydown", (event) => {
  if ($("arena-screen").classList.contains("hidden") || event.target.tagName === "INPUT") {
    return;
  }
  const key = event.key.toLowerCase();
  if (key === "a") takeTurn("attack");
  if (key === "h") takeTurn("heal");
  if (key === "d") takeTurn("defend");
});

showRecord();
