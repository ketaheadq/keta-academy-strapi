import { factories } from "@strapi/strapi";
import { google } from "googleapis";
import { onaySurumu } from "../../../legal/hesap-onayi";

export default factories.createCoreController("plugin::users-permissions.user", ({ strapi }) => ({
	async googleAuth(ctx) {
		try {
			const redirectUri =
				process.env.GOOGLE_REDIRECT_URI || "http://localhost:1337/api/auth/google/callback";

			// ✅ Capture mobile params, and the account-text version the visitor agreed to
			const { redirect: appRedirect, mobile, onay } = ctx.query;

			const oauth2Client = new google.auth.OAuth2(
				process.env.GOOGLE_CLIENT_ID,
				process.env.GOOGLE_CLIENT_SECRET,
				redirectUri,
			);

			const scopes = [
				"https://www.googleapis.com/auth/userinfo.email",
				"https://www.googleapis.com/auth/userinfo.profile",
			];

			// ✅ Encode mobile params in state (survives Google redirect)
			const statePayload = {
				mobile: mobile === "true",
				redirect: appRedirect,
				onay: onaySurumu(onay),
			};
			const state = Buffer.from(JSON.stringify(statePayload)).toString("base64");

			const authUrl = oauth2Client.generateAuthUrl({
				access_type: "offline",
				scope: scopes,
				state, // ✅ Use encoded state
			});

			ctx.redirect(authUrl);
		} catch (error) {
			console.error("❌ Google Auth Error:", error);
			ctx.badRequest("Failed to generate Google auth URL", {
				error: error.message,
			});
		}
	},

	async googleCallback(ctx) {
		try {
			const { code, state } = ctx.request.query;

			if (!code || typeof code !== "string") {
				return ctx.badRequest("Authorization code is required");
			}

			// ✅ Decode mobile params from state
			let isMobile = false;
			let appRedirect = null;
			let onay: string | null = null;
			try {
				if (state && typeof state === "string") {
					const stateData = JSON.parse(Buffer.from(state, "base64").toString("utf-8"));
					isMobile = stateData.mobile === true;
					appRedirect = stateData.redirect;
					onay = onaySurumu(stateData.onay);
				}
			} catch {
				// Bad state: fall back to the web redirect.
			}

			const redirectUri =
				process.env.GOOGLE_REDIRECT_URI || "http://localhost:1337/api/auth/google/callback";

			const oauth2Client = new google.auth.OAuth2(
				process.env.GOOGLE_CLIENT_ID,
				process.env.GOOGLE_CLIENT_SECRET,
				redirectUri,
			);

			const tokenResponse = await oauth2Client.getToken(code);
			const tokens = tokenResponse.tokens;
			oauth2Client.setCredentials(tokens);

			const oauth2 = google.oauth2({ version: "v2", auth: oauth2Client });
			const { data: googleUser } = await oauth2.userinfo.get();

			if (!googleUser.email) {
				return ctx.badRequest("Email not provided by Google");
			}

			let user = await strapi.db.query("plugin::users-permissions.user").findOne({
				where: { email: googleUser.email },
			});

			if (!user) {
				const defaultRole = await strapi.db.query("plugin::users-permissions.role").findOne({
					where: { type: "authenticated" },
				});

				user = await strapi.db.query("plugin::users-permissions.user").create({
					data: {
						username: googleUser.email.split("@")[0],
						email: googleUser.email,
						confirmed: true,
						blocked: false,
						provider: "google",
						role: defaultRole.id,
						...(googleUser.given_name && {
							firstName: googleUser.given_name,
						}),
						...(googleUser.family_name && {
							lastName: googleUser.family_name,
						}),
						...(googleUser.picture && {
							profilePicture: googleUser.picture,
						}),
						// Account texts agreed to before Google (onayTarihi is set by the lifecycle).
						...(onay && { onaySurumu: onay }),
					},
				});
			} else if (onay && user.onaySurumu !== onay) {
				// An existing user agreed to a newer version on this sign-in.
				user = await strapi.db
					.query("plugin::users-permissions.user")
					.update({ where: { id: user.id }, data: { onaySurumu: onay } });
			}

			const jwtToken = strapi.plugin("users-permissions").service("jwt").issue({
				id: user.id,
			});

			const sanitizedUser = {
				id: user.id,
				username: user.username,
				email: user.email,
				provider: user.provider,
				confirmed: user.confirmed,
				blocked: user.blocked,
				createdAt: user.createdAt,
				updatedAt: user.updatedAt,
				sinif: user.sinif ?? null,
				hedef: user.hedef ?? null,
				...(user.firstName && { firstName: user.firstName }),
				...(user.lastName && { lastName: user.lastName }),
				...(user.profilePicture && { profilePicture: user.profilePicture }),
			};

			// ✅ MOBILE REDIRECT: Check if mobile + custom scheme
			if (isMobile && appRedirect?.startsWith("ketaakademi://")) {
				const mobileUrl = `${appRedirect}?token=${jwtToken}&user=${encodeURIComponent(
					JSON.stringify(sanitizedUser),
				)}&success=true`;
				return ctx.redirect(mobileUrl);
			}

			// 🌐 Default web redirect (your original logic)
			const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
			const callbackUrl = new URL("/auth/callback", frontendUrl);

			callbackUrl.searchParams.set("token", jwtToken);
			callbackUrl.searchParams.set("user", JSON.stringify(sanitizedUser));
			callbackUrl.searchParams.set("success", "true");

			ctx.redirect(callbackUrl.toString());
		} catch (error) {
			console.error("❌ Google OAuth error:", error);

			// ✅ Also handle mobile for error case
			const { state } = ctx.request.query;
			let isMobile = false;
			let appRedirect = null;
			try {
				if (state && typeof state === "string") {
					const stateData = JSON.parse(Buffer.from(state, "base64").toString("utf-8"));
					isMobile = stateData.mobile === true;
					appRedirect = stateData.redirect;
				}
			} catch (_e) {}

			if (isMobile && appRedirect?.startsWith("ketaakademi://")) {
				const errorUrl = `${appRedirect}?error=authentication_failed&message=${encodeURIComponent(
					error.message,
				)}&success=false`;
				return ctx.redirect(errorUrl);
			}

			// Default web error redirect
			const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
			const errorUrl = new URL("/auth/callback", frontendUrl);
			errorUrl.searchParams.set("error", "authentication_failed");
			errorUrl.searchParams.set("message", error.message);
			errorUrl.searchParams.set("success", "false");

			ctx.redirect(errorUrl.toString());
		}
	},

	/**
	 * PUT /api/profil { sinif?: 5–12 | null, hedef?: "okul" | "lgs" | "yks" | null }
	 * Sets the signed-in student's grade and goal (signup step, Google sign-ups, later changes).
	 */
	async updateProfile(ctx) {
		const authHeader = ctx.request.headers.authorization;
		if (!authHeader?.startsWith("Bearer ")) return ctx.unauthorized("Giriş yapmanız gerekiyor");
		let decoded: { id?: number } | null = null;
		try {
			decoded = await strapi
				.plugin("users-permissions")
				.service("jwt")
				.verify(authHeader.substring(7));
		} catch {
			return ctx.unauthorized("Oturum geçersiz");
		}
		if (!decoded?.id) return ctx.unauthorized("Oturum geçersiz");

		const user = await strapi.db
			.query("plugin::users-permissions.user")
			.findOne({ where: { id: decoded.id } });
		if (!user || user.blocked) return ctx.unauthorized("Kullanıcı bulunamadı");

		const body = (ctx.request.body ?? {}) as { sinif?: unknown; hedef?: unknown };
		const data: { sinif?: number | null; hedef?: string | null } = {};
		if ("sinif" in body) {
			const sinif = body.sinif === null ? null : Number(body.sinif);
			if (sinif !== null && !(Number.isInteger(sinif) && sinif >= 5 && sinif <= 12)) {
				return ctx.badRequest("Sınıf 5 ile 12 arasında olmalı");
			}
			data.sinif = sinif;
		}
		if ("hedef" in body) {
			const hedef = body.hedef === null ? null : String(body.hedef);
			if (hedef !== null && !["okul", "lgs", "yks"].includes(hedef)) {
				return ctx.badRequest("Hedef okul, lgs ya da yks olmalı");
			}
			data.hedef = hedef;
		}
		if (!Object.keys(data).length) return ctx.badRequest("Güncellenecek alan yok");

		const updated = await strapi.db
			.query("plugin::users-permissions.user")
			.update({ where: { id: user.id }, data });
		ctx.send({ sinif: updated.sinif ?? null, hedef: updated.hedef ?? null });
	},

	async verifyToken(ctx) {
		try {
			const authHeader = ctx.request.headers.authorization;

			if (!authHeader?.startsWith("Bearer ")) {
				return ctx.unauthorized("Authorization header with Bearer token is required");
			}

			const token = authHeader.substring(7);

			const decoded = await strapi.plugin("users-permissions").service("jwt").verify(token);

			if (!decoded?.id) {
				return ctx.unauthorized("Invalid token");
			}

			const user = await strapi.db.query("plugin::users-permissions.user").findOne({
				where: { id: decoded.id },
				populate: ["role"],
			});

			if (!user) {
				return ctx.unauthorized("User not found");
			}

			if (user.blocked) {
				return ctx.unauthorized("User is blocked");
			}

			const sanitizedUser = {
				id: user.id,
				username: user.username,
				email: user.email,
				provider: user.provider,
				confirmed: user.confirmed,
				blocked: user.blocked,
				role: user.role?.name || "authenticated",
				createdAt: user.createdAt,
				updatedAt: user.updatedAt,
				sinif: user.sinif ?? null,
				hedef: user.hedef ?? null,
				...(user.firstName && { firstName: user.firstName }),
				...(user.lastName && { lastName: user.lastName }),
				...(user.profilePicture && { profilePicture: user.profilePicture }),
			};

			ctx.send({
				message: "🎉 JWT Authentication successful!",
				user: sanitizedUser,
				tokenInfo: {
					issuedAt: new Date(decoded.iat * 1000),
					expiresAt: new Date(decoded.exp * 1000),
					isValid: true,
				},
				timestamp: new Date().toISOString(),
			});
		} catch (error) {
			console.error("❌ Token verification error:", error);
			console.error("❌ Error details:", error.message);
			ctx.unauthorized("Invalid or expired token", { error: error.message });
		}
	},
}));
