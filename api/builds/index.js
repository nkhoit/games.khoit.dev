// Report the exact revisions shipped inside this deployment, not another host's HEAD.
module.exports = async function (context) {
  context.res = {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' },
    body: JSON.stringify(require('../catalog.json'))
  };
};
