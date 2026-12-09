const documents = require('./lib/documents');
App({onLaunch(){try{documents.init();}catch(error){console.warn(error.message);}}});
