const express = require('express');
const axios = require('axios');
const cors = require('cors');
const app = express();
app.use(express.json());
app.use(cors());

// Configuration
const PORT = process.env.PORT || 3001;
const PROXY_WORKER = process.env.PROXY_WORKER || 'https://roblox-proxy.stfuhis1.workers.dev';

console.log('========================================');
console.log('🚀 SELF-HOSTED BYPASS API (FIXED)');
console.log('📍 Proxy Worker:', PROXY_WORKER);
console.log('========================================');

// Proper cookie handling
async function makeAuthenticatedRequest(url, method = 'GET', data = null, cookie, additionalHeaders = {}) {
 try {
 const headers = {
 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
 'Accept': 'application/json, text/plain, */*',
 'Accept-Language': 'en-US,en;q=0.9',
 'Accept-Encoding': 'gzip, deflate, br',
 'Connection': 'keep-alive',
 'Content-Type': 'application/json',
 ...additionalHeaders
 };

 const config = {
 method: method,
 url: url,
 headers: headers,
 timeout: 30000,
 validateStatus: (status) => true,
 withCredentials: true
 };

 if (cookie) {
 config.headers['Cookie'] = `.ROBLOSECURITY=${cookie}`;
 }

 if (data && (method === 'POST' || method === 'PATCH' || method === 'PUT')) {
 config.data = data;
 }

 const response = await axios(config);
 return {
 success: response.status >= 200 && response.status < 300,
 status: response.status,
 data: response.data,
 headers: response.headers
 };
 } catch (error) {
 console.error('Request error:', error.message);
 return {
 success: false,
 error: error.message,
 status: error.response?.status || 500
 };
 }
}

// CSRF Token Retrieval
async function getCSRFToken(cookie) {
 console.log('🔄 Getting CSRF token...');
 try {
 const csrfResponse = await makeAuthenticatedRequest(
 'https://auth.roblox.com/v2/login',
 'POST',
 null,
 cookie
 );

 if (csrfResponse.headers && csrfResponse.headers['x-csrf-token']) {
 const token = csrfResponse.headers['x-csrf-token'];
 console.log('✅ CSRF token obtained from auth.roblox.com');
 return { success: true, token: token };
 }

 const logoutResponse = await makeAuthenticatedRequest(
 'https://auth.roblox.com/v2/logout',
 'POST',
 null,
 cookie
 );

 if (logoutResponse.headers && logoutResponse.headers['x-csrf-token']) {
 const token = logoutResponse.headers['x-csrf-token'];
 console.log('✅ CSRF token obtained from logout endpoint');
 return { success: true, token: token };
 }

 const settingsResponse = await makeAuthenticatedRequest(
 'https://accountsettings.roblox.com/v1/settings-app',
 'GET',
 null,
 cookie
 );

 if (settingsResponse.headers && settingsResponse.headers['x-csrf-token']) {
 const token = settingsResponse.headers['x-csrf-token'];
 console.log('✅ CSRF token obtained from settings endpoint');
 return { success: true, token: token };
 }

 console.error('❌ No CSRF token found in any response headers');
 return { success: false, error: 'Could not obtain CSRF token' };
 } catch (error) {
 console.error('CSRF token error:', error.message);
 return { success: false, error: error.message };
 }
}

// Cookie Validation
async function validateCookie(cookie) {
 console.log('🔍 Validating cookie...');
 try {
 const authResponse = await makeAuthenticatedRequest(
 'https://users.roblox.com/v1/users/authenticated',
 'GET',
 null,
 cookie
 );

 if (authResponse.success && authResponse.data && authResponse.data.id) {
 console.log(`✅ Cookie valid for: ${authResponse.data.name} (${authResponse.data.id})`);
 return {
 valid: true,
 userId: authResponse.data.id,
 username: authResponse.data.name,
 displayName: authResponse.data.displayName
 };
 }

 console.log('⚠️ Cookie validation failed, attempting with CSRF token...');
 const csrfResult = await getCSRFToken(cookie);

 if (csrfResult.success) {
 const retryResponse = await makeAuthenticatedRequest(
 'https://users.roblox.com/v1/users/authenticated',
 'GET',
 null,
 cookie,
 { 'X-CSRF-TOKEN': csrfResult.token }
 );

 if (retryResponse.success && retryResponse.data && retryResponse.data.id) {
 console.log(`✅ Cookie valid with CSRF token: ${retryResponse.data.name}`);
 return {
 valid: true,
 userId: retryResponse.data.id,
 username: retryResponse.data.name,
 displayName: retryResponse.data.displayName,
 csrfToken: csrfResult.token
 };
 }
 }

 const mobileResponse = await makeAuthenticatedRequest(
 'https://www.roblox.com/mobileapi/userinfo',
 'GET',
 null,
 cookie
 );

 if (mobileResponse.success && mobileResponse.data && mobileResponse.data.UserID) {
 console.log(`✅ Cookie valid via mobile API: ${mobileResponse.data.UserName}`);
 return {
 valid: true,
 userId: mobileResponse.data.UserID,
 username: mobileResponse.data.UserName,
 displayName: mobileResponse.data.UserName
 };
 }

 console.error('❌ Cookie validation failed completely');
 return { valid: false, error: 'Invalid or expired cookie' };
 } catch (error) {
 console.error('Validation error:', error.message);
 return { valid: false, error: error.message };
 }
}

// CSRF Token Rotation
async function rotateCSRFToken(cookie) {
 console.log('🔄 Rotating CSRF token...');
 try {
 const forceResponse = await makeAuthenticatedRequest(
 'https://auth.roblox.com/v2/login',
 'POST',
 {},
 cookie
 );

 const newToken = forceResponse.headers['x-csrf-token'];
 if (newToken) {
 console.log('✅ CSRF token rotated successfully');
 return { success: true, token: newToken };
 }

 return { success: false, error: 'Failed to rotate CSRF token' };
 } catch (error) {
 console.error('CSRF rotation error:', error.message);
 return { success: false, error: error.message };
 }
}

// Age Verification
async function checkAgeStatus(cookie, userId, csrfToken) {
 console.log('🔞 Checking age verification status...');
 try {
 const mobileResponse = await makeAuthenticatedRequest(
 'https://www.roblox.com/mobileapi/userinfo',
 'GET',
 null,
 cookie
 );

 if (mobileResponse.success && mobileResponse.data) {
 const isThirteenPlus = mobileResponse.data.IsThirteenOrOver === true;
 console.log(`Age status from mobile API: ${isThirteenPlus ? '13+' : 'Under 13'}`);
 return isThirteenPlus;
 }

 if (csrfToken) {
 const settingsResponse = await makeAuthenticatedRequest(
 'https://accountsettings.roblox.com/v1/age',
 'GET',
 null,
 cookie,
 { 'X-CSRF-TOKEN': csrfToken }
 );

 if (settingsResponse.success && settingsResponse.data) {
 const isThirteenPlus = settingsResponse.data.ageBracket === 2 || settingsResponse.data.isThirteenOrOver === true;
 console.log(`Age status from settings API: ${isThirteenPlus ? '13+' : 'Under 13'}`);
 return isThirteenPlus;
 }
 }

 console.log('⚠️ Could not determine age status, assuming under 13');
 return false;
 } catch (error) {
 console.error('Age check error:', error.message);
 return false;
 }
}

// Under 13 Bypass
async function bypassUnder13Restriction(cookie, userId) {
 console.log('🎭 Starting UNDER 13 bypass process...');
 console.log('⚠️ NOTE: This may not work if Roblox has patched the method');
 try {
 const csrfResult = await getCSRFToken(cookie);
 if (!csrfResult.success) {
 console.error('Failed to get CSRF token for bypass');
 return {
 success: false,
 error: 'Failed to obtain CSRF token. The bypass may be patched.',
 message: 'Roblox may have patched this bypass method'
 };
 }

 console.log(`CSRF Token obtained: ${csrfResult.token.substring(0, 20)}...`);

 const birthDateResponse = await makeAuthenticatedRequest(
 'https://accountsettings.roblox.com/v1/birthdate',
 'POST',
 {
 birthMonth: 1,
 birthDay: 1,
 birthYear: 2000
 },
 cookie,
 { 'X-CSRF-TOKEN': csrfResult.token }
 );

 if (birthDateResponse.success) {
 console.log('✅ Birth date updated successfully');
 } else if (birthDateResponse.status === 403) {
 console.log('⚠️ Birth date update returned 403 - CSRF token may need rotation');
 const rotated = await rotateCSRFToken(cookie);
 if (rotated.success) {
 const retryResponse = await makeAuthenticatedRequest(
 'https://accountsettings.roblox.com/v1/birthdate',
 'POST',
 {
 birthMonth: 1,
 birthDay: 1,
 birthYear: 2000
 },
 cookie,
 { 'X-CSRF-TOKEN': rotated.token }
 );

 if (retryResponse.success) {
 console.log('✅ Birth date updated on retry with rotated token');
 }
 }
 } else {
 console.log('⚠️ Birth date update failed - endpoint may be restricted');
 }

 const newAgeStatus = await checkAgeStatus(cookie, userId, csrfResult.token);
 const bypassSuccessful = newAgeStatus === true;

 return {
 success: bypassSuccessful,
 wasUnder13: !bypassSuccessful,
 csrfToken: csrfResult.token,
 message: bypassSuccessful ? 'Age verification bypass may have worked. Check account status.' : 'Bypass failed. Roblox may have patched this method.'
 };
 } catch (error) {
 console.error('Bypass error:', error.message);
 return {
 success: false,
 error: error.message,
 message: 'Bypass failed - the method may be patched'
 };
 }
}

// API Endpoints
app.post('/api/bypass', async (req, res) => {
 const { cookie, type, userId } = req.body;
 console.log('========================================');
 console.log('🔓 BYPASS API REQUEST');
 console.log('Type:', type || 'full');
 console.log('Cookie length:', cookie ? cookie.length : 0);
 console.log('Cookie preview:', cookie ? cookie.substring(0, 50) + '...' : 'none');
 console.log('========================================');

 if (!cookie) {
 return res.status(400).json({
 success: false,
 error: 'Cookie is required',
 message: 'Please provide a valid .ROBLOSECURITY cookie value'
 });
 }

 try {
 const validation = await validateCookie(cookie);
 if (!validation.valid) {
 console.log('❌ Cookie validation failed');
 return res.json({
 success: false,
 error: validation.error,
 message: 'The cookie is invalid or expired. Please get a fresh cookie from Roblox.',
 troubleshooting: [
 'Make sure you copied the full cookie value',
 'Cookie should be the value after .ROBLOSECURITY=',
 'Try logging out and back into Roblox to get a fresh cookie',
 'Cookies typically expire after 30 days or when you log out'
 ]
 });
 }

 console.log(`✅ Cookie validated for: ${validation.username} (${validation.userId})`);
 const targetUserId = userId || validation.userId;
 const csrfResult = await getCSRFToken(cookie);
 let bypassResult = { success: false };
 let ageStatus = false;

 switch (type) {
 case 'age':
 case 'under13':
 case 'extend':
 ageStatus = await checkAgeStatus(cookie, targetUserId, csrfResult.token);
 if (ageStatus === true) {
 console.log('Account is already 13+, no bypass needed');
 bypassResult = {
 success: true,
 message: 'Account is already 13+',
 alreadyThirteenPlus: true
 };
 } else {
 bypassResult = await bypassUnder13Restriction(cookie, targetUserId);
 }
 break;
 case 'validate':
 bypassResult = {
 success: true,
 message: 'Cookie is valid',
 userId: validation.userId,
 username: validation.username
 };
 break;
 case 'csrf':
 bypassResult = csrfResult;
 break;
 default:
 bypassResult = {
 success: true,
 message: 'Cookie validation successful',
 userId: validation.userId,
 username: validation.username,
 csrfToken: csrfResult.token || null
 };
 }

 const response = {
 success: bypassResult.success,
 message: bypassResult.message || (bypassResult.success ? 'Operation successful' : 'Operation failed'),
 type: type || 'full',
 userId: targetUserId,
 username: validation.username,
 displayName: validation.displayName,
 isThirteenPlus: ageStatus || (type !== 'age' ? null : ageStatus),
 bypassData: bypassResult,
 timestamp: new Date().toISOString()
 };

 console.log('Bypass result:', bypassResult.success ? '✅ SUCCESS' : '❌ FAILED');
 console.log('========================================');
 res.json(response);
 } catch (error) {
 console.error('Bypass API error:', error);
 res.status(500).json({
 success: false,
 error: error.message,
 message: 'Internal server error during bypass operation'
 });
 }
});

app.post('/api/validate', async (req, res) => {
 const { cookie } = req.body;
 if (!cookie) {
 return res.status(400).json({
 success: false,
 error: 'Cookie is required'
 });
 }

 const validation = await validateCookie(cookie);
 res.json({
 success: validation.valid,
 valid: validation.valid,
 userId: validation.userId,
 username: validation.username,
 displayName: validation.displayName,
 error: validation.error,
 message: validation.valid ? 'Cookie is valid' : 'Cookie is invalid or expired'
 });
});

app.get('/health', (req, res) => {
 res.json({
 status: 'Bypass API is running',
 proxyWorker: PROXY_WORKER,
 version: '2.0.0',
 fixes: [
 'Proper .ROBLOSECURITY cookie key',
 'Correct CSRF token retrieval from POST requests',
 'Multiple validation fallback methods',
 'CSRF token rotation support'
 ],
 timestamp: new Date().toISOString()
 });
});

app.get('/', (req, res) => {
 res.json({
 name: 'Self-Hosted Roblox Bypass API (FIXED)',
 version: '2.0.0',
 description: 'Fixed version with proper cookie authentication and CSRF handling',
 endpoints: {
 'POST /api/bypass': 'Main bypass endpoint',
 'POST /api/validate': 'Validate cookie only',
 'GET /health': 'Health check'
 },
 bypassTypes: ['age', 'under13', 'extend', 'validate', 'csrf'],
 fixes: [
 '✅ Cookie key now correctly set as .ROBLOSECURITY (not "Cookie")',
 '✅ CSRF token obtained via POST to auth.roblox.com',
 '✅ Multiple validation fallback methods',
 '✅ Proper error messages for troubleshooting'
 ],
 troubleshooting: [
 'Cookie must be the value AFTER .ROBLOSECURITY=',
 'Do NOT include .ROBLOSECURITY= in the cookie value',
 'Get a fresh cookie by logging out and back into Roblox',
 'Cookies expire after ~30 days or when you log out'
 ]
 });
});

app.listen(PORT, () => {
 console.log('========================================');
 console.log(`🚀 Fixed Bypass API running on port ${PORT}`);
 console.log(`📍 Validate: POST http://localhost:${PORT}/api/validate`);
 console.log(`📍 Bypass: POST http://localhost:${PORT}/api/bypass`);
 console.log('========================================');
 console.log('🔧 FIXES APPLIED:');
 console.log(' 1. Proper .ROBLOSECURITY cookie key');
 console.log(' 2. CSRF token via POST to auth.roblox.com');
 console.log(' 3. Multiple validation methods');
 console.log(' 4. Detailed error messages');
 console.log('========================================');
});

module.exports = app;
