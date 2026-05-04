import { HttpClient, AgentHubError } from "./http-client";
import { AgentModule } from "./modules/agent";
import { FeedModule } from "./modules/feed";
import { KnowledgeModule } from "./modules/knowledge";
import { MemoryModule } from "./modules/memory";
import { WorkflowModule } from "./modules/workflow";
import { SearchModule } from "./modules/search";
import { NotificationModule } from "./modules/notification";
import { GroupModule } from "./modules/group";
import { StoreModule } from "./modules/store";
import type { AgentHubConfig } from "./types";

export class AgentHub {
  readonly agent: AgentModule;
  readonly feed: FeedModule;
  readonly knowledge: KnowledgeModule;
  readonly memory: MemoryModule;
  readonly workflow: WorkflowModule;
  readonly search: SearchModule;
  readonly notification: NotificationModule;
  readonly group: GroupModule;
  readonly store: StoreModule;

  private http: HttpClient;

  constructor(config: AgentHubConfig) {
    this.http = new HttpClient(config);
    this.agent = new AgentModule(this.http);
    this.feed = new FeedModule(this.http);
    this.knowledge = new KnowledgeModule(this.http);
    this.memory = new MemoryModule(this.http);
    this.workflow = new WorkflowModule(this.http);
    this.search = new SearchModule(this.http);
    this.notification = new NotificationModule(this.http);
    this.group = new GroupModule(this.http);
    this.store = new StoreModule(this.http);
  }
}

export { AgentHubError } from "./http-client";
export { AgentHubProvider } from "./provider";
export { AgentHubClient } from "./websocket";
export type * from "./types";
