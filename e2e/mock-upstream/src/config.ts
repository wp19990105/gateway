export interface EnvConfig {
  port: number;
  host: string;
  configPath: string;
}

const config: EnvConfig = {
  port: parseInt(process.env.PORT || "8090", 10),
  host: process.env.HOST || "0.0.0.0",
  configPath: process.env.CONFIG_PATH || "./data/config.json",
};

export default config;
