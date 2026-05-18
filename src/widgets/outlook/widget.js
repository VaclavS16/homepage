import outlookProxyHandler from "./proxy";

const widget = {
  proxyHandler: outlookProxyHandler,

  mappings: {
    unread: {
      endpoint: "unread",
      validate: ["unreadCount", "extraCount", "messages"],
    },
  },
};

export default widget;
