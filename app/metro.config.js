// The game travels as one .html file, which Metro does not treat as an asset
// unless it is told to.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('html');
module.exports = config;
