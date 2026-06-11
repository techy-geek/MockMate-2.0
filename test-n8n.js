const https = require('https');

const data = JSON.stringify({
  jobTitle: "Developer",
  jobDescription: "React"
});

const options = {
  hostname: 'mockmate.app.n8n.cloud',
  port: 443,
  path: '/webhook/get-interview-questions',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': data.length
  }
};

const req = https.request(options, (res) => {
  let body = '';
  res.on('data', (chunk) => {
    body += chunk;
  });
  res.on('end', () => {
    console.log(`STATUS: ${res.statusCode}`);
    console.log(`BODY: ${body}`);
  });
});

req.on('error', (e) => {
  console.error(`Problem with request: ${e.message}`);
});

req.write(data);
req.end();
