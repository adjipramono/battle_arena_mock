// =====================================================================
// THE GAME ENGINE (the "logic")
//
// These are the SAME functions you wrote in Python for the console game:
//     roll_damage()  ->  rollDamage()
//     attack()       ->  attack()
//     heal()         ->  heal()
//
// The screen code (game.js) never decides anything. It asks this engine
// what happened, then shows it. That is the frontend / backend split.
// =====================================================================

const MAX_HP = 100;

// How hard the monster hits on each difficulty: [lowest, highest]
const DAMAGE_RANGE = {
  easy: [4, 12],
  normal: [5, 15],   // the same as the console game
  hard: [6, 16],
};


// ---------- small building blocks (each one does ONE job) ----------

// A random whole number from low to high, including both.
function randomInt(low, high) {
  return Math.floor(Math.random() * (high - low + 1)) + low);
}

// Python: roll_damage(low=5, high=15)
function rollDamage(low = 5, high = 15) {
  randomInt(low,high);
  
  
}

// Python: attack(hp, damage). Subtract the damage, but never go below 0.
function attack(hp, damage) {
  return Math.max(0, hp - damage);
}

// Python: heal(hp, amount=15, max_hp=100). Add HP, but never go above the maximum.
function heal(hp, amount = 15, maxHp = MAX_HP) {
  return Math.min(maxHp, hp + amount);
}

// 1 in 5 hits is a critical hit (20%).
function isCritical() {
  return randomInt[1, 5] === 1; 
}

// The monster's "brain": when it is badly hurt, it sometimes heals (1 time in 3).
function enemyChoice(monsterHp) {
  if (monsterHp <= 30 && randomInt(1,3) === 1) {
    return "heal";
  }
  return "attack";
}


// ---------- the game's data lives HERE, inside the engine ----------
let game = null;

function snapshot() {
  return {
    heroName: game.heroName,
    monsterName: game.monsterName,
    difficulty: game.difficulty,
    heroHp: game.heroHp,
    monsterHp: game.monsterHp,
    turn: game.turn,
    over: game.over,
    winner: game.winner,
  };
}

function startNewGame(settings) {
  const difficulty = DAMAGE_RANGE[settings.difficulty] ? settings.difficulty : "normal";
  game = {
    heroName: (settings.heroName || "").trim().slice(0, 16) || "Byte",
    monsterName: settings.monsterName || "Bugzilla",
    difficulty: difficulty,
    heroHp: MAX_HP,
    monsterHp: MAX_HP,
    turn: 0,
    over: false,
    winner: null,
  };
  return snapshot();
}

// One full turn: the hero acts, then the monster acts.
// Returns a list of EVENTS (what happened, in order) so the screen can show them.
function playTurn(action) {
  if (!game || game.over) {
    return { events: [], state: game ? snapshot() : null };
  }
  if (!["attack", "heal", "defend"].includes(action)) {
    throw new Error("Unknown action: " + action);
  }

  const events = [];
  let defending = false;
  game.turn += 1;

  // ----- the hero's move -----
  if (action === "attack") {
    let damage = rollDamage();
    const crit = isCritical();
    if (crit) {
      damage = damage * 2;
    }
    game.monsterHp = attack(game.monsterHp, damage);
    events.push({ actor: "hero", type: "attack", damage: damage, crit: crit, hp: game.monsterHp });
  } else if (action === "heal") {
    const before = game.heroHp;
    game.heroHp = heal(game.heroHp);
    events.push({ actor: "hero", type: "heal", amount: game.heroHp - before, hp: game.heroHp });
  } else {
    defending = true;
    events.push({ actor: "hero", type: "defend" });
  }

  // ----- the monster's move (only if it is still alive) -----
  if (game.monsterHp > 0) {
    if (enemyChoice(game.monsterHp) === "heal") {
      const before = game.monsterHp;
      game.monsterHp = heal(game.monsterHp);
      events.push({ actor: "monster", type: "heal", amount: game.monsterHp - before, hp: game.monsterHp });
    } else {
      const [low, high] = DAMAGE_RANGE[game.difficulty];
      let damage = rollDamage(low, high);
      const crit = isCritical();
      if (crit) {
        damage = damage * 2;
      }
      if (defending) {
        damage = Math.floor(damage / 2);   // the shield halves the hit
      }
      game.heroHp = attack(game.heroHp, damage);
      events.push({ actor: "monster", type: "attack", damage: damage, crit: crit, blocked: defending, hp: game.heroHp });
    }
  }

  // ----- is the battle over? -----
  if (game.monsterHp === 0) {
    game.over = true;
    game.winner = "hero";
  } else if (game.heroHp === 0) {
    game.over = true;
    game.winner = "monster";
  }
  if (game.over) {
    events.push({ type: "end", winner: game.winner });
  }

  return { events: events, state: snapshot() };
}


// ---------- the Engine: the ONLY thing the screen code talks to ----------
// (Both methods return Promises, so the screen code works the same way
//  whether the logic runs here in the browser or on a Python server.)
const Engine = {
  newGame(settings) {
    return Promise.resolve(startNewGame(settings));
  },
  turn(action) {
    try {
      return Promise.resolve(playTurn(action));
    } catch (error) {
      return Promise.reject(error);
    }
  },
};

// This lets us test the engine in Node. The browser ignores it.
if (typeof module !== "undefined") {
  module.exports = { Engine, rollDamage, attack, heal, enemyChoice, isCritical, DAMAGE_RANGE, MAX_HP };
}
