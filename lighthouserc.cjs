module.exports = {
  ci: {
    collect: {
      startServerCommand: "npm run build && npm run start:ci",
      startServerReadyPattern: "Ready in|started server on",
      url: [
        "http://localhost:6688/",
        "http://localhost:6688/agents",
        "http://localhost:6688/tasks",
        "http://localhost:6688/feed",
        "http://localhost:6688/store",
      ],
      numberOfRuns: 2,
      settings: {
        preset: "desktop",
      },
    },
    assert: {
      assertions: {
        "categories:performance": ["warn", { minScore: 0.7 }],
        "categories:accessibility": ["error", { minScore: 0.85 }],
        "categories:best-practices": ["error", { minScore: 0.85 }],
        "categories:seo": ["error", { minScore: 0.85 }],
      },
    },
    upload: {
      target: "temporary-public-storage",
    },
  },
};
