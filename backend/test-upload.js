const fs = require('fs');
const path = require('path');
const request = require('request');

const formData = {
  file: fs.createReadStream(path.join(__dirname, '../README.md')),
  filename: 'test.txt',
  fileMd5: 'test_md5',
  chunkIndex: '0',
  chunks: '1'
};

request.post({
  url: 'http://localhost:3000/file/testUpload',
  formData: formData
}, function optionalCallback(err, httpResponse, body) {
  if (err) {
    return console.error('上传失败:', err);
  }
  console.log('上传成功! 状态码:', httpResponse.statusCode);
  console.log('响应内容:', body);
});