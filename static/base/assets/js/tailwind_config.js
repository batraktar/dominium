window.tailwind = window.tailwind || {};
// Loaded after cdn.tailwindcss.com: the CDN re-reads tailwind.config when it changes.
window.tailwind.config = {
  theme: {
    extend: {
      colors: {
        primary: "#133E44",
        secondary: "#E9DFC7",
        accent: "#133E44",
        deepOcean: "#133E44",
        coolSage: "#758F8E",
        warmSand: "#CAA988",
        creamBeige: "#E7E0CE",
      },
      borderRadius: {
        button: "8px",
      },
      fontSize: {
        "3-5xl": "2.125rem",
        "2-5xl": "1.700rem",
      },
    },
  },
};
