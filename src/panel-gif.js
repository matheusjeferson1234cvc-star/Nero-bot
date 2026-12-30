'use strict';
const path = require('node:path');
const {AttachmentBuilder} = require('discord.js');

function panelGif(key, name = 'nero-' + key + '.gif') {
  return new AttachmentBuilder(path.join(__dirname, '..', 'assets', 'paineis', key + '.gif'), {name});
}
module.exports = panelGif;
