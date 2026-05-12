module.exports = {
  checkAuth: (req, token) => {
    if (!token || token === process.env.CUBEJS_API_SECRET) {
      return {
        securityContext: {
          company: "AsterBridge Analytics",
        },
      };
    }

    throw new Error("Invalid Cube token");
  },
};
