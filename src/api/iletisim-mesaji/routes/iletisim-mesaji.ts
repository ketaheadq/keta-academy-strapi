// Messages from the contact form on /iletisim, sent without sign-up.
// No core routes: messages hold e-mail addresses and phone numbers and are read only in the admin panel.
export default {
	routes: [{ method: "POST", path: "/iletisim-mesajlari", handler: "iletisim-mesaji.submit" }],
};
