'use strict';
const crypto=require('node:crypto');
function key(){const raw=process.env.TOKEN_ENCRYPTION_KEY||'';if(!/^[a-f0-9]{64}$/i.test(raw))throw new Error('TOKEN_ENCRYPTION_KEY must be 64 hexadecimal characters (32 bytes).');return Buffer.from(raw,'hex');}
function encrypt(plaintext){const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',key(),iv);const data=Buffer.concat([cipher.update(String(plaintext),'utf8'),cipher.final()]);return {ciphertext:data.toString('base64'),iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64')};}
function decrypt(row){const decipher=crypto.createDecipheriv('aes-256-gcm',key(),Buffer.from(row.token_iv,'base64'));decipher.setAuthTag(Buffer.from(row.token_tag,'base64'));return Buffer.concat([decipher.update(Buffer.from(row.token_ciphertext,'base64')),decipher.final()]).toString('utf8');}
module.exports={encrypt,decrypt};
