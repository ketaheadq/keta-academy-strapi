// Pre-registration for a program, sent from its page on the site without sign-up.
// No core routes: ön kayıtlar hold parents' phone numbers and are read only in the admin panel.
export default {
	routes: [{ method: "POST", path: "/programlar/:slug/on-kayit", handler: "on-kayit.submit" }],
};
