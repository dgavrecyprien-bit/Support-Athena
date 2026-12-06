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
// ==========================================
// PARTIE 2/4 — COMMANDES DU BOT
// ==========================================

const commands = [
  {
    name: "help",
    description: "Affiche les commandes du bot"
  },
  {
    name: "serverinfo",
    description: "Affiche les informations du serveur"
  },
  {
    name: "userinfo",
    description: "Affiche les informations d'un membre",
    options: [
      {
        name: "membre",
        description: "Le membre à consulter",
        type: 6,
        required: false
      }
    ]
  },
  {
    name: "avatar",
    description: "Affiche l'avatar d'un membre",
    options: [
      {
        name: "membre",
        description: "Le membre à consulter",
        type: 6,
        required: false
      }
    ]
  },
  {
    name: "clear",
    description: "Supprime plusieurs messages",
    options: [
      {
        name: "nombre",
        description: "Nombre de messages à supprimer",
        type: 4,
        required: true,
        min_value: 1,
        max_value: 100
      }
    ]
  },
  {
    name: "kick",
    description: "Expulse un membre",
    options: [
      {
        name: "membre",
        description: "Le membre à expulser",
        type: 6,
        required: true
      },
      {
        name: "raison",
        description: "Raison de l'expulsion",
        type: 3,
        required: false
      }
    ]
  },
  {
    name: "ban",
    description: "Bannit un membre",
    options: [
      {
        name: "membre",
        description: "Le membre à bannir",
        type: 6,
        required: true
      },
      {
        name: "raison",
        description: "Raison du bannissement",
        type: 3,
        required: false
      }
    ]
  },
  {
    name: "unban",
    description: "Débannit un utilisateur",
    options: [
      {
        name: "identifiant",
        description: "Identifiant Discord",
        type: 3,
        required: true
      }
    ]
  },
  {
    name: "lock",
    description: "Verrouille le salon actuel"
  },
  {
    name: "unlock",
    description: "Déverrouille le salon actuel"
  }
];

// ==========================================
// FIN DE LA PARTIE 2/4
// ==========================================
// ==========================================
// PARTIE 3/4 — EXÉCUTION DES COMMANDES
// ==========================================

client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const { commandName } = interaction;

  try {
    // HELP
    if (commandName === "help") {
      return interaction.reply({
        content: "**Support Athena — Commandes disponibles**\n\n/help\n/serverinfo\n/userinfo\n/avatar\n/clear\n/kick\n/ban\n/unban\n/lock\n/unlock",
        ephemeral: true
      });
    }

    // SERVERINFO
    if (commandName === "serverinfo") {
      const guild = interaction.guild;

      return interaction.reply({
        embeds: [{
          title: `Informations de ${guild.name}`,
          fields: [
            { name: "Membres", value: `${guild.memberCount}`, inline: true },
            { name: "Salons", value: `${guild.channels.cache.size}`, inline: true },
            { name: "Créé le", value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:D>` }
          ],
          color: 5793266
        }]
      });
    }

    // USERINFO
    if (commandName === "userinfo") {
      const member = interaction.options.getMember("membre") || interaction.member;

      return interaction.reply({
        embeds: [{
          title: `Informations de ${member.user.tag}`,
          thumbnail: { url: member.user.displayAvatarURL() },
          fields: [
            { name: "ID", value: member.id },
            { name: "Compte créé", value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:D>` },
            { name: "A rejoint", value: `<t:${Math.floor(member.joinedTimestamp / 1000)}:D>` }
          ],
          color: 5793266
        }]
      });
    }

    // AVATAR
    if (commandName === "avatar") {
      const user = interaction.options.getUser("membre") || interaction.user;

      return interaction.reply({
        embeds: [{
          title: `Avatar de ${user.tag}`,
          image: { url: user.displayAvatarURL({ size: 1024 }) },
          color: 5793266
        }]
      });
    }

    // CLEAR
    if (commandName === "clear") {
      if (!interaction.memberPermissions.has("ManageMessages")) {
        return interaction.reply({ content: "Tu n'as pas la permission.", ephemeral: true });
      }

      const nombre = interaction.options.getInteger("nombre");

      await interaction.channel.bulkDelete(nombre, true);

      return interaction.reply({
        content: `${nombre} messages supprimés.`,
        ephemeral: true
      });
    }

    // KICK
    if (commandName === "kick") {
      if (!interaction.memberPermissions.has("KickMembers")) {
        return interaction.reply({ content: "Tu n'as pas la permission.", ephemeral: true });
      }

      const member = interaction.options.getMember("membre");
      const raison = interaction.options.getString("raison") || "Aucune raison";

      if (!member) {
        return interaction.reply({ content: "Membre introuvable.", ephemeral: true });
      }

      await member.kick(raison);

      return interaction.reply({
        content: `${member.user.tag} a été expulsé. Raison : ${raison}`
      });
    }

    // BAN
    if (commandName === "ban") {
      if (!interaction.memberPermissions.has("BanMembers")) {
        return interaction.reply({ content: "Tu n'as pas la permission.", ephemeral: true });
      }

      const member = interaction.options.getMember("membre");
      const raison = interaction.options.getString("raison") || "Aucune raison";

      if (!member) {
        return interaction.reply({ content: "Membre introuvable.", ephemeral: true });
      }

      await member.ban({ reason: raison });

      return interaction.reply({
        content: `${member.user.tag} a été banni. Raison : ${raison}`
      });
    }

    // UNBAN
    if (commandName === "unban") {
      if (!interaction.memberPermissions.has("BanMembers")) {
        return interaction.reply({ content: "Tu n'as pas la permission.", ephemeral: true });
      }

      const identifiant = interaction.options.getString("identifiant");

      await interaction.guild.members.unban(identifiant);

      return interaction.reply({
        content: `L'utilisateur ${identifiant} a été débanni.`
      });
    }

    // LOCK
    if (commandName === "lock") {
      if (!interaction.memberPermissions.has("ManageChannels")) {
        return interaction.reply({ content: "Tu n'as pas la permission.", ephemeral: true });
      }

      await interaction.channel.permissionOverwrites.edit(
        interaction.guild.roles.everyone,
        { SendMessages: false }
      );

      return interaction.reply({ content: "Salon verrouillé." });
    }

    // UNLOCK
    if (commandName === "unlock") {
      if (!interaction.memberPermissions.has("ManageChannels")) {
        return interaction.reply({ content: "Tu n'as pas la permission.", ephemeral: true });
      }

      await interaction.channel.permissionOverwrites.edit(
        interaction.guild.roles.everyone,
        { SendMessages: null }
      );

      return interaction.reply({ content: "Salon déverrouillé." });
    }

  } catch (error) {
    console.error("Erreur commande :", error);

    const message = {
      content: "Une erreur est survenue pendant l'exécution de la commande.",
      ephemeral: true
    };

    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(message).catch(() => {});
    } else {
      await interaction.reply(message).catch(() => {});
    }
  }
});

// ==========================================
// FIN DE LA PARTIE 3/4
// ==========================================
// ==========================================
// PARTIE 4/4 — ENREGISTREMENT ET DÉMARRAGE
// ==========================================

// Enregistrement des commandes slash
const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);

async function registerCommands() {
  try {
    console.log("Enregistrement des commandes...");

    await rest.put(
      Routes.applicationGuildCommands(
        process.env.CLIENT_ID,
        process.env.GUILD_ID
      ),
      { body: commands }
    );

    console.log("Commandes enregistrées avec succès !");
  } catch (error) {
    console.error("Erreur d'enregistrement :", error);
  }
}

// Connexion du bot
client.once("ready", () => {
  console.log(`Support Athena est connecté en tant que ${client.user.tag}`);
});

// Vérification des identifiants
if (!process.env.DISCORD_TOKEN) {
  console.error("Erreur : DISCORD_TOKEN manquant dans le fichier .env");
  process.exit(1);
}

if (!process.env.CLIENT_ID || !process.env.GUILD_ID) {
  console.error("Erreur : CLIENT_ID ou GUILD_ID manquant dans le fichier .env");
  process.exit(1);
}

// Démarrage
(async () => {
  await registerCommands();
  await client.login(process.env.DISCORD_TOKEN);
})();

// ==========================================
// FIN DU BOT SUPPORT ATHENA
// =========================================
