import type { StrapiApp } from "@strapi/strapi/admin";
import favicon from "./extensions/favicon.png";
import { PhoneIcon } from "./widgets/phone-icon";

export default {
	config: {
		locales: ["tr"],
		head: { favicon },
	},
	register(app: StrapiApp) {
		// Admin home: the teacher's call list (program pre-registrations and deneme report requests)
		// and lessons without a topic.
		app.widgets.register({
			id: "deneme-panel",
			icon: PhoneIcon,
			title: {
				id: "deneme-panel.title",
				defaultMessage: "Arama listesi: ön kayıtlar ve deneme raporları",
			},
			component: async () => {
				const { DenemePanelWidget } = await import("./widgets/deneme-panel-widget");
				return DenemePanelWidget;
			},
		});
	},
	bootstrap() {},
};
