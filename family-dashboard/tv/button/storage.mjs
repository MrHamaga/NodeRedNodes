// This must run before @matter/main initializes its storage and signal handlers.
import {config} from '@matter/nodejs/config';
import {homedir} from 'node:os';
import {join} from 'node:path';

process.umask(0o077);
config.defaultStoragePath = join(homedir(), '.family-dashboard-tv', 'matter');
config.trapProcessSignals = false;
config.loadConfigFile = false;
config.loadProcessArgv = false;
config.loadProcessEnv = false;
