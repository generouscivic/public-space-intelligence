function ts() {
  return new Date().toISOString();
}

function info(scope, ...args) {
  console.log(`[${ts()}] [${scope}]`, ...args);
}

function warn(scope, ...args) {
  console.warn(`[${ts()}] [${scope}]`, ...args);
}

function error(scope, ...args) {
  console.error(`[${ts()}] [${scope}]`, ...args);
}

module.exports = { info, warn, error };
