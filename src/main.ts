import "./style.css";

import { configureOAuth } from "@atcute/oauth-browser-client";
import {
  CompositeDidDocumentResolver,
  LocalActorResolver,
  PlcDidDocumentResolver,
  WebDidDocumentResolver,
  XrpcHandleResolver,
} from "@atcute/identity-resolver";
import metadata from "./oauth-client-metadata.json" with { type: "json" };

import "./components/atproto-login.ts";
import "./components/about-view.ts";
import "./components/app-nav.ts";
import "./components/app-root.ts";
import "./components/activity-card.ts";
import "./components/trail-card.ts";
import "./components/tab-switcher.ts";
import "./components/post-detail.ts";
import "./components/trail-detail.ts";
import "./components/trails-list.ts";
import "./components/compose-card.ts";
import "./components/activity-feed.ts";

// ── ATProto OAuth configuration ───────────────────────────────────
configureOAuth({
  metadata: {
    redirect_uri: metadata.redirect_uris[0],
    ...metadata,
  },
  identityResolver: new LocalActorResolver({
    handleResolver: new XrpcHandleResolver({
      serviceUrl: "https://public.api.bsky.app",
    }),
    didDocumentResolver: new CompositeDidDocumentResolver({
      methods: {
        plc: new PlcDidDocumentResolver(),
        web: new WebDidDocumentResolver(),
      },
    }),
  }),
});
