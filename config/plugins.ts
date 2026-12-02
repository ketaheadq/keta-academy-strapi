export default ({ env }) => ({
	// Upload provider for actual file uploads
	upload: {
		config:
			env("UPLOAD_PROVIDER", "cloudinary") === "local"
				? {
						provider: "local",
					}
				: {
						provider: "cloudinary",
						providerOptions: {
							cloud_name: env("CLOUDINARY_CLOUD_NAME"),
							api_key: env("CLOUDINARY_API_KEY"),
							api_secret: env("CLOUDINARY_ENCRYPTION_KEY"),
						},
					},
	},
	"users-permissions": {
		config: {
			// Fields a student may send when signing up, besides username, email and password.
			// Values are still checked against the user schema (sinif 5–12, hedef enum).
			// onaySurumu: the account-text version they agreed to (src/legal/hesap-onayi.ts).
			register: { allowedFields: ["sinif", "hedef", "onaySurumu"] },
		},
	},
	documentation: {
		enabled: true,
		config: {
			generateDefaultResponse: true,
			// Optional: customize further below
		},
	},
});
