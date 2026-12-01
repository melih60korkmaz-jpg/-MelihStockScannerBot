// Donusturucu tek dosyalik HTML olarak pakete girer: metro'ya .html uzantisini varlik olarak tanit.
const { getDefaultConfig } = require('expo/metro-config');
const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('html');
module.exports = config;
