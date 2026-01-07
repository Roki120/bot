const { 
    Client, 
    GatewayIntentBits, 
    Routes, 
    REST, 
    SlashCommandBuilder, 
    ActionRowBuilder, 
    ButtonBuilder, 
    ButtonStyle, 
    ModalBuilder, 
    TextInputBuilder, 
    TextInputStyle, 
    Events, 
    EmbedBuilder 
} = require("discord.js");
const fs = require("fs");
const path = require("path");

const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages]
});

// Putanja do zajedničkog fajla gde čuvamo podatke o kanalima dugmadi
const DATA_FILE = path.join(__dirname, "buttons_data.json");

// Funkcija za učitavanje podataka iz zajedničkog fajla
function loadData() {
    if (fs.existsSync(DATA_FILE)) {
        try {
            return JSON.parse(fs.readFileSync(DATA_FILE));
        } catch (error) {
            console.error("Greška pri čitanju JSON fajla:", error);
            return {};  // Ako dođe do greške, vraćamo prazan objekat
        }
    }
    return {};  // Ako fajl ne postoji, vraćamo prazan objekat
}

// Funkcija za čuvanje podataka u zajednički fajl
function saveData(data) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 4));
}

// Podešavanje ID-a bota i tokena
const CLIENT_ID = "1448217922093846538";  
const DISCORD_TOKEN = "MTQ0ODIxNzkyMjA5Mzg0NjUzOA.GErRvm.XOwO5qVjqve0ennoNTSEGUrBAzBJl1ReqpgCIo";  // ZAMENI SVOJIM TOKENOM

// Lista administrativnih uloga koje mogu koristiti setbutton, zabrane i obavestenja
const ADMIN_ROLES = ["Boss", "Lider", "Zamenik", "Podlider"]; // Korišćenje naziva uloga

// Komanda za postavljanje dugmadi
const commands = [
    new SlashCommandBuilder()
        .setName("setbutton")
        .setDescription("Postavi dugme u kanal")
        .addStringOption(option => 
            option.setName("vrsta")
            .setDescription("Zabrana / Odsustvo / Obavestenje")
            .setRequired(true)
            .addChoices(
                { name: "Zabrana", value: "Zabrana" },
                { name: "Odsustvo", value: "Odsustvo" },
                { name: "Obavestenje", value: "Obavestenje" }
            )
        )
        .addChannelOption(option =>
            option.setName("kanal")
            .setDescription("Kanal gde se dugme šalje")
            .setRequired(true)
        )
].map(cmd => cmd.toJSON());

const rest = new REST({ version: '10' }).setToken(DISCORD_TOKEN);

// Registracija komandi na svim serverima
(async () => {
    try {
        console.log("Registering slash commands...");
        await rest.put(
            Routes.applicationCommands(CLIENT_ID),  // Registracija na svim serverima
            { body: commands }
        );
        console.log("Slash commands registered.");
    } catch (err) {
        console.error("Error registering commands:", err);
    }
})();

// Kada bot startuje
client.on("clientReady", () => {
    console.log(`🤖  Bot je pokrenut kao ${client.user.tag}`);
});

// Interakcije sa komandama
client.on(Events.InteractionCreate, async interaction => {
    if (interaction.isChatInputCommand()) {
        if (interaction.commandName === "setbutton") {
            const vrsta = interaction.options.getString("vrsta");
            const kanal = interaction.options.getChannel("kanal");
            const guildId = interaction.guildId;

            // Učitaj sve podatke za sve servere
            let buttonChannels = loadData();  // Učitavamo podatke iz zajedničkog fajla

            // Provera uloga korisnika koji je pokrenuo komandu
            const member = await interaction.guild.members.fetch(interaction.user.id);
            const roles = member.roles.cache.map(role => role.name); // Uzimamo nazive uloga korisnika

            // Provera da li korisnik ima administrativnu ulogu
            const hasRole = ADMIN_ROLES.some(role => roles.includes(role));

            // Komanda za Zabranu, Odsustvo i Obavestenje može se koristiti samo ako korisnik ima administrativne uloge
            if ((vrsta === "Zabrana" || vrsta === "Odsustvo" || vrsta === "Obavestenje") && !hasRole) {
                return interaction.reply({ content: "Nemaš dozvolu za postavljanje ovog dugmeta. Potrebne su administrativne uloge!", flags: 64 });
            }

            // Ako ne postoji podaci za guild, napravi prazan objekat za taj guild
            if (!buttonChannels[guildId]) buttonChannels[guildId] = {};
            buttonChannels[guildId][vrsta] = kanal.id;

            // Čuvanje podataka u zajednički fajl
            saveData(buttonChannels);  // Čuvamo podatke za sve servere u jedan fajl

            let dugme;
            let dugmeTekst;

            // Kreiraj dugme na osnovu vrste
            if (vrsta === "Zabrana") {
                dugmeTekst = "Daj Zabranu"; 
                dugme = new ActionRowBuilder().addComponents(
                    new ButtonBuilder().setCustomId("Zabrana").setLabel("⛔️ Zabrana ⛔️").setStyle(ButtonStyle.Danger)
                );
            } else if (vrsta === "Odsustvo") {
                dugmeTekst = "📅 Prijavi Odsustvo"; 
                dugme = new ActionRowBuilder().addComponents(
                    new ButtonBuilder().setCustomId("Odsustvo").setLabel("📅 Odsustvo 📅").setStyle(ButtonStyle.Success)
                );
            } else if (vrsta === "Obavestenje") {
                dugmeTekst = "📢 Objavi Obaveštenje"; 
                dugme = new ActionRowBuilder().addComponents(
                    new ButtonBuilder().setCustomId("Obavestenje").setLabel("📢 Obaveštenje 📢").setStyle(ButtonStyle.Primary)
                );
            }

            // Pošaljite dugme u kanal koji je izabran
            await kanal.send({ content: dugmeTekst, components: [dugme] });
            await interaction.reply({ content: `Dugme ${vrsta} je postavljeno u kanal ${kanal}`, flags: 64 });
        }
    }

    if (interaction.isButton()) {
        const member = await interaction.guild.members.fetch(interaction.user.id);
        const roles = member.roles.cache.map(role => role.name); 
        const hasRole = ADMIN_ROLES.some(role => roles.includes(role));

        // Ograničavamo dugme samo na administratore za Zabranu i Obavestenje
        if ((interaction.customId === "Zabrana" || interaction.customId === "Obavestenje") && !hasRole) {
            return interaction.reply({ content: "Nemaš dozvolu za korišćenje ovog dugmeta. Potrebne su administrativne uloge!", flags: 64 });
        }

        let modal;

        // Prikazivanje modalnog prozora na osnovu vrste dugmeta
        if (interaction.customId === "Zabrana") {
            modal = new ModalBuilder().setCustomId("modal_Zabrana").setTitle("Unesite podatke o zabrani");
            modal.addComponents(
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("igrac").setLabel("👨🏻‍💼 Igrač (Ime_Prezime)").setStyle(TextInputStyle.Short).setRequired(true)),
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("razlog").setLabel("🤔 Razlog").setStyle(TextInputStyle.Paragraph).setRequired(true)),
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("datum").setLabel("📅 Datum Zabrane").setStyle(TextInputStyle.Short).setRequired(true)),
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("vreme").setLabel("📝 Vreme isteka zabrane").setStyle(TextInputStyle.Short).setRequired(true)),
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("kaznio").setLabel("👮 Kaznio").setStyle(TextInputStyle.Short).setRequired(true))
            );
        } else if (interaction.customId === "Odsustvo") {
            modal = new ModalBuilder().setCustomId("modal_Odsustvo").setTitle("Unesite podatke o odsustvu");
            modal.addComponents(
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("igrac").setLabel("👨🏻‍💼 Igrač (Ime_Prezime)").setStyle(TextInputStyle.Short).setRequired(true)),
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("datumOdlaska").setLabel("📅 Datum odlaska").setStyle(TextInputStyle.Short).setRequired(true)),
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("datumDolaska").setLabel("📅 Datum dolaska").setStyle(TextInputStyle.Short).setRequired(true)),
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("razlog").setLabel("🤔 Razlog").setStyle(TextInputStyle.Paragraph).setRequired(true))
            );
        } else if (interaction.customId === "Obavestenje") {
            modal = new ModalBuilder().setCustomId("modal_Obavestenje").setTitle("Unesite obaveštenje");
            modal.addComponents(
                new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("tekst").setLabel("Vaše obaveštenje").setStyle(TextInputStyle.Paragraph).setRequired(true))
            );
        }

        // Prikazivanje modalnog prozora
        if (modal) await interaction.showModal(modal);
    }

    if (interaction.isModalSubmit()) {
        let embed;
        const guildId = interaction.guildId;

        if (interaction.customId === "modal_Zabrana") {
            const igrac = interaction.fields.getTextInputValue("igrac");
            const razlog = interaction.fields.getTextInputValue("razlog");
            const datum = interaction.fields.getTextInputValue("datum");
            const vreme = interaction.fields.getTextInputValue("vreme");
            const kaznio = interaction.fields.getTextInputValue("kaznio");

            embed = new EmbedBuilder()
                .setTitle("⛔️ Zabrana ⛔️")
                .setColor("Red")
                .addFields(
                    { name: "👨🏻‍💼 Igrač", value: igrac, inline: true },
                    { name: "📅 Datum Zabrane", value: datum, inline: true },
                    { name: "📝 Vreme isteka zabrane", value: vreme, inline: true },
                    { name: "🤔 Razlog", value: razlog },
                    { name: "👮 Kaznio", value: kaznio }
                )
                .setFooter({ text: "👋 Vidimo se uskoro! @here" })
                .setTimestamp();
        } else if (interaction.customId === "modal_Odsustvo") {
            const igrac = interaction.fields.getTextInputValue("igrac");
            const datumOdlaska = interaction.fields.getTextInputValue("datumOdlaska");
            const datumDolaska = interaction.fields.getTextInputValue("datumDolaska");
            const razlog = interaction.fields.getTextInputValue("razlog");

            embed = new EmbedBuilder()
                .setTitle("📅 Odsustvo 📅")
                .setColor("Yellow")
                .addFields(
                    { name: "👨🏻‍💼 Igrač", value: igrac, inline: true },
                    { name: "📅 Datum odlaska", value: datumOdlaska, inline: true },
                    { name: "📅 Datum dolaska", value: datumDolaska, inline: true },
                    { name: "🤔 Razlog", value: razlog }
                )
                .setTimestamp();
        } else if (interaction.customId === "modal_Obavestenje") {
            const tekst = interaction.fields.getTextInputValue("tekst");

            embed = new EmbedBuilder()
                .setTitle("📢 Obaveštenje 📢")
                .setColor("Blue")
                .setDescription(tekst)
                .setTimestamp();
        }

        // Nađi kanal za dugme
        let buttonType = interaction.customId.includes("Zabrana") ? "Zabrana" :
                         interaction.customId.includes("Odsustvo") ? "Odsustvo" : "Obavestenje";

        const buttonChannels = loadData();
        const channelId = buttonChannels[guildId]?.[buttonType];
        if (!channelId) return interaction.reply({ content: "Kanali za ovo dugme nisu postavljeni.", flags: 64 });

        const channel = await client.channels.fetch(channelId);
        await channel.send({ embeds: [embed] });
        await interaction.reply({ content: "Podaci su uspešno poslati!", flags: 64 });
    }
});

// Logovanje bota
client.login(DISCORD_TOKEN);
