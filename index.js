
require("dotenv").config();

const {
  Client,
  GatewayIntentBits,
  Partials,
  EmbedBuilder,
  PermissionsBitField,
  ChannelType,
  REST,
  Routes,
  SlashCommandBuilder
} = require("discord.js");

const fs = require("fs");

// ================== CONFIGURATION ==================

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;
const PREFIX = "!";

if (!DISCORD_TOKEN || !CLIENT_ID || !GUILD_ID) {
  console.error("Configure DISCORD_TOKEN, CLIENT_ID et GUILD_ID dans .env");
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildModeration
  ],
  partials: [Partials.Message, Partials.Channel]
});

// ================== BASE DE DONNÉES ==================

const DB_FILE = "./database.json";

let db = {
  guilds: {},
  warnings: {},
  afk: {}
};

if (fs.existsSync(DB_FILE)) {
  try {
    db = { ...db, ...JSON.parse(fs.readFileSync(DB_FILE, "utf8")) };
  } catch (error) {
    console.error("Erreur de lecture de database.json :", error);
  }
}

function saveDB() {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function getConfig(guildId) {
  if (!db.guilds[guildId]) {
    db.guilds[guildId] = {
      prefix: PREFIX,
      logs: null,
      welcome: null,
      staff: null
    };
  }
  return db.guilds[guildId];
}

function afkKey(guildId, userId) {
  return `${guildId}:${userId}`;
}

// ================== OUTILS ==================

function isSlash(ctx) {
  return typeof ctx.isChatInputCommand === "function" &&
    ctx.isChatInputCommand();
}

function getText(ctx) {
  return isSlash(ctx)
    ? (ctx.options.getString("texte") || "")
    : (ctx.args || []).join(" ");
}

function getMember(ctx) {
  if (isSlash(ctx)) return ctx.options.getMember("membre");

  const mentioned = ctx.message.mentions.members.first();
  if (mentioned) return mentioned;

  const id = ctx.args?.[0]?.replace(/[<@!>]/g, "");
  return id ? ctx.guild.members.cache.get(id) : null;
}

function getRole(ctx) {
  if (isSlash(ctx)) return ctx.options.getRole("role");

  const mentioned = ctx.message.mentions.roles.first();
  if (mentioned) return mentioned;

  const id = ctx.args?.[0]?.replace(/[<@&>]/g, "");
  return id ? ctx.guild.roles.cache.get(id) : null;
}

function getChannel(ctx) {
  if (isSlash(ctx)) return ctx.options.getChannel("salon");

  const mentioned = ctx.message.mentions.channels.first();
  if (mentioned) return mentioned;

  const id = ctx.args?.[0]?.replace(/[<#>]/g, "");
  return id ? ctx.guild.channels.cache.get(id) : null;
}

function getNumber(ctx, fallback = 1) {
  const value = isSlash(ctx)
    ? ctx.options.getInteger("nombre")
    : Number(ctx.args?.[0]);

  return Number.isFinite(value) ? value : fallback;
}

function isAdmin(ctx) {
  return ctx.memberPermissions?.has(
    PermissionsBitField.Flags.Administrator
  ) || ctx.member?.permissions?.has(
    PermissionsBitField.Flags.Administrator
  );
}

function hasPermission(ctx, permission) {
  return ctx.memberPermissions?.has(permission) ||
    ctx.member?.permissions?.has(permission);
}

async function reply(ctx, content, ephemeral = true) {
  if (isSlash(ctx)) {
    if (ctx.replied || ctx.deferred) {
      return ctx.followUp({ content, ephemeral });
    }
    return ctx.reply({ content, ephemeral });
  }
  return ctx.reply(content);
}

async function requireAdmin(ctx) {
  if (isAdmin(ctx)) return true;
  await reply(ctx, "Permission administrateur nécessaire.");
  return false;
}

async function requireMod(ctx) {
  if (
    isAdmin(ctx) ||
    hasPermission(ctx, PermissionsBitField.Flags.ModerateMembers)
  ) return true;

  await reply(ctx, "Permission de modération nécessaire.");
  return false;
}

async function sendLog(guild, content) {
  const id = getConfig(guild.id).logs;
  if (!id) return;

  const channel = guild.channels.cache.get(id);
  if (!channel) return;

  await channel.send({
    embeds: [
      new EmbedBuilder()
        .setColor("#5865F2")
        .setDescription(content)
        .setTimestamp()
    ]
  }).catch(() => {});
}

// ================== 65 COMMANDES ==================

const commandNames = [
  "help", "ping", "serverinfo", "userinfo", "avatar",
  "servericon", "membercount", "rolelist", "channellist",
  "botinfo", "uptime", "say", "embed", "poll",
  "suggest", "report", "ticket", "ticketclose", "ticketadd",
  "ticketremove", "setlogs", "setwelcome", "setstaff",
  "setprefix", "prefix", "announce", "clear", "slowmode",
  "lock", "unlock", "hide", "show", "nick", "kick",
  "ban", "unban", "timeout", "untimeout", "warn",
  "warnings", "clearwarn", "purge", "purgebots",
  "purgeuser", "roleadd", "roleremove", "roleinfo",
  "channelinfo", "createchannel", "createrole", "afk",
  "back", "eightball", "choose", "roll", "coinflip",
  "random", "math", "reverse", "uppercase", "lowercase",
  "invite", "serverstats", "usercount", "ia"
];

const descriptions = {
  help: "Afficher les commandes",
  ping: "Voir la latence",
  serverinfo: "Informations du serveur",
  userinfo: "Informations d'un membre",
  avatar: "Afficher un avatar",
  servericon: "Afficher l'icône du serveur",
  membercount: "Nombre de membres",
  rolelist: "Liste des rôles",
  channellist: "Liste des salons",
  botinfo: "Informations du bot",
  uptime: "Temps de fonctionnement",
  say: "Faire parler le bot",
  embed: "Envoyer un embed",
  poll: "Créer un sondage",
  suggest: "Envoyer une suggestion",
  report: "Signaler un problème",
  ticket: "Créer un ticket",
  ticketclose: "Fermer un ticket",
  ticketadd: "Ajouter un membre au ticket",
  ticketremove: "Retirer un membre du ticket",
  setlogs: "Configurer les logs",
  setwelcome: "Configurer les bienvenues",
  setstaff: "Configurer le rôle du staff",
  setprefix: "Modifier le préfixe",
  prefix: "Voir le préfixe",
  announce: "Faire une annonce",
  clear: "Supprimer des messages",
  slowmode: "Configurer le mode lent",
  lock: "Verrouiller un salon",
  unlock: "Déverrouiller un salon",
  hide: "Cacher un salon",
  show: "Afficher un salon",
  nick: "Modifier un pseudo",
  kick: "Expulser un membre",
  ban: "Bannir un membre",
  unban: "Débannir un membre",
  timeout: "Mettre en timeout",
  untimeout: "Retirer un timeout",
  warn: "Avertir un membre",
  warnings: "Voir les avertissements",
  clearwarn: "Effacer les avertissements",
  purge: "Nettoyer les messages",
  purgebots: "Supprimer les messages des bots",
  purgeuser: "Supprimer les messages d'un membre",
  roleadd: "Ajouter un rôle",
  roleremove: "Retirer un rôle",
  roleinfo: "Informations sur un rôle",
  channelinfo: "Informations sur un salon",
  createchannel: "Créer un salon",
  createrole: "Créer un rôle",
  afk: "Activer le statut AFK",
  back: "Retirer le statut AFK",
  eightball: "Réponse aléatoire",
  choose: "Choisir entre plusieurs propositions",
  roll: "Lancer un dé",
  coinflip: "Pile ou face",
  random: "Nombre aléatoire",
  math: "Calculatrice simple",
  reverse: "Inverser un texte",
  uppercase: "Mettre en majuscules",
  lowercase: "Mettre en minuscules",
  invite: "Lien d'invitation",
  serverstats: "Statistiques du serveur",
  usercount: "Nombre de membres",
  ia: "Assistant à réponses prédéfinies"
};

const slashCommands = commandNames.map(name => {
  const command = new SlashCommandBuilder()
    .setName(name)
    .setDescription(descriptions[name]);

  command.addStringOption(option =>
    option.setName("texte")
      .setDescription("Texte ou raison")
      .setRequired(false)
  );

  command.addUserOption(option =>
    option.setName("membre")
      .setDescription("Membre concerné")
      .setRequired(false)
  );

  command.addIntegerOption(option =>
    option.setName("nombre")
      .setDescription("Nombre")
      .setRequired(false)
  );

  command.addRoleOption(option =>
    option.setName("role")
      .setDescription("Rôle concerné")
      .setRequired(false)
  );

  command.addChannelOption(option =>
    option.setName("salon")
      .setDescription("Salon concerné")
      .addChannelTypes(ChannelType.GuildText)
      .setRequired(false)
  );

  return command.toJSON();
});

// ================== EXÉCUTION DES COMMANDES ==================

async function execute(name, ctx) {
  const guild = ctx.guild;
  const text = getText(ctx);
  const target = getMember(ctx);
  const role = getRole(ctx);
  const channel = getChannel(ctx);
  const number = getNumber(ctx);
  const cfg = guild ? getConfig(guild.id) : null;
  const author = ctx.user || ctx.author;

  switch (name) {
    case "help": {
      const embed = new EmbedBuilder()
        .setColor("#5865F2")
        .setTitle("Support Athena — Commandes")
        .setDescription(
          commandNames.map(c => `\`/${c}\`  •  \`!${c}\``).join("\n")
        )
        .setFooter({ text: "65 commandes • Support Athena" });

      return isSlash(ctx)
        ? ctx.reply({ embeds: [embed], ephemeral: true })
        : ctx.reply({ embeds: [embed] });
    }

    case "ping":
      return reply(ctx, `Pong ! ${client.ws.ping} ms`);

    case "serverinfo": {
      const embed = new EmbedBuilder()
        .setColor("#5865F2")
        .setTitle(guild.name)
        .addFields(
          { name: "ID", value: guild.id, inline: true },
          { name: "Membres", value: `${guild.memberCount}`, inline: true },
          { name: "Salons", value: `${guild.channels.cache.size}`, inline: true },
          { name: "Rôles", value: `${guild.roles.cache.size}`, inline: true },
          { name: "Création", value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:D>` }
        );

      if (guild.iconURL()) embed.setThumbnail(guild.iconURL({ size: 512 }));
      return ctx.reply({ embeds: [embed] });
    }

    case "userinfo": {
      const user = target?.user || author;
      const embed = new EmbedBuilder()
        .setColor("#5865F2")
        .setTitle(`Profil de ${user.tag}`)
        .setThumbnail(user.displayAvatarUR
