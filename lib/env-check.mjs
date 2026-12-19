const required = ['MONGODB_URI'];
const optional = ['NEXT_PUBLIC_GOOGLE_MAPS_KEY', 'OTP_PROVIDER_URL', 'OTP_PROVIDER_TOKEN', 'GROQ_API_KEY'];
const absent = required.filter((name) => !process.env[name]);
const missingOptional = optional.filter((name) => !process.env[name]);
console.log('SARATHI environment audit');
console.log(`Required variables missing: ${absent.join(', ') || 'none'}`);
console.log(`Optional integrations unconfigured: ${missingOptional.join(', ') || 'none'}`);
console.log('No secret values are printed.');
if (absent.length) process.exitCode = 1;
