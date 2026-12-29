// Says whether Expo can send the owner's iPad app to Apple by itself, and how the last sendings went.
// Prints yes / no and states only, never a key or its number: the build log is public.
const app = 'e2baba98-9910-4915-b60c-e66eebaf803a';
const ask = async (query) => {
  const r = await fetch('https://api.expo.dev/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.EXPO_TOKEN}` },
    body: JSON.stringify({ query, variables: { app } })
  });
  const j = await r.json();
  if (j.errors) console.log('Expo says:', j.errors.map((e) => e.message).join(' | '));
  return j.data?.app?.byId;
};
(async () => {
  const s = await ask('query($app:String!){app{byId(appId:$app){submissions(filter:{platform:IOS},offset:0,limit:5){id status createdAt submittedBuild{id} error{errorCode message}}}}}');
  for (const x of s?.submissions || []) console.log('SENT', x.createdAt, x.status, x.submittedBuild?.id || 'from address', x.error ? `${x.error.errorCode} ${x.error.message}` : '');
  const k = await ask('query($app:String!){app{byId(appId:$app){iosAppCredentials{id appStoreConnectApiKeyForSubmissions{id}}}}}');
  console.log('KEY FOR SENDING SAVED AT EXPO:', (k?.iosAppCredentials || []).some((c) => c.appStoreConnectApiKeyForSubmissions) ? 'yes' : 'no');
})();
