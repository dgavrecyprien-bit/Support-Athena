require("dotenv").config();

const fs = require("node:fs");
const path = require("node:path");

const {
  Client,
  GatewayIntentBits,
  Partials,
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  ChannelType,
  PermissionsBitField
} = require("discord.js");

// CONFIGURATION
const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;

if (!TOKEN || !CLIENT_ID) {
  console.error("Configuration manquante dans .env");
  process.exit(1);
}

// BASE DE DONNÉES
const DATA_DIR = path.join(__dirname, "data");

fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_FILE = path.join(DATA_DIR, "database.json");

function readDB() {
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  } catch {
    return {};
  }
}

const db = readDB();

function saveDB() {
  fs.writeFileSync(
    DB_FILE,
    JSON.stringify(db, null, 2)
  );
}

function guildData(guildId) {
  db[guildId] ??= {
    warnings: {},
    blacklist: [],
    whitelist: [],
    config: {},
    service: {},
    absences: {},
    tickets: {}
  };

  return db[guildId];
}

// CLIENT DISCORD
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildVoiceStates
  ],
  partials: [
    Partials.Message,
    Partials.Channel,
    Partials.GuildMember
  ]
});

// PERMISSIONS
function isMod(interaction) {
  return (
    interaction.memberPermissions?.has(
      PermissionFlagsBits.ModerateMembers
    ) ||
    interaction.memberPermissions?.has(
      PermissionFlagsBits.ManageMessages
    ) ||
    interaction.memberPermissions?.has(
      PermissionFlagsBits.Administrator
    )
  );
}

function isAdmin(interaction) {
  return interaction.memberPermissions?.has(
    PermissionFlagsBits.Administrator
  );
}

// RÉPONSES
function fail(interaction, message) {
  return interaction.reply({
    content: "⛔ " + message,
    ephemeral: true
  });
}

function createEmbed(title, description) {
  return new EmbedBuilder()
    .setColor(0x5865F2)
    .setTitle(title)
    .setDescription(description)
    .setTimestamp();
}

async function reply(interaction, title, description) {
  return interaction.reply({
    embeds: [createEmbed(title, description)],
    ephemeral: true
  });
}

function memberOption(interaction) {
  return interaction.options.getMember("membre");
}

function textOption(interaction) {
  return interaction.options.getString("texte");
}

function requireMod(interaction) {
  if (!isMod(interaction)) {
    fail(interaction, "Permission de modération nécessaire.");
    return false;
  }

  return true;
}

function requireAdmin(interaction) {
  if (!isAdmin(interaction)) {
    fail(interaction, "Permission administrateur nécessaire.");
    return false;
  }

  return true;
}
