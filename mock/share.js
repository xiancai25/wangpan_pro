const mockList = [
  {
    url: '/api/share/loadShareList/',
    method: 'get',
    response: () => {
      return {
        code: 2000,
        data: {
          total: 6,
          list: [
            {
              id: 1,
              shareId: 's1',
              fileId: 'f1',
              filename: '项目资料',
              fileType: 0,
              folderType: 1,
              shareType: 1,
              shareTime: '2024-01-15 10:00:00',
              expireTime: '2024-01-22 10:00:00',
              viewCount: 15,
              saveCount: 3,
              sharePassword: null,
              shareUser: '测试用户'
            },
            {
              id: 2,
              shareId: 's2',
              fileId: 'f5',
              filename: '简历.pdf',
              fileType: 7,
              folderType: 0,
              shareType: 2,
              shareTime: '2024-01-14 14:30:00',
              expireTime: '2024-01-21 14:30:00',
              viewCount: 28,
              saveCount: 5,
              sharePassword: '123456',
              shareUser: '测试用户'
            },
            {
              id: 3,
              shareId: 's3',
              fileId: 'f8',
              filename: '风景照.jpg',
              fileType: 1,
              folderType: 0,
              shareType: 1,
              shareTime: '2024-01-13 09:15:00',
              expireTime: '2024-01-20 09:15:00',
              viewCount: 42,
              saveCount: 8,
              sharePassword: null,
              shareUser: '测试用户'
            },
            {
              id: 4,
              shareId: 's4',
              fileId: 'f9',
              filename: '产品介绍.mp4',
              fileType: 3,
              folderType: 0,
              shareType: 1,
              shareTime: '2024-01-12 16:45:00',
              expireTime: '2024-01-19 16:45:00',
              viewCount: 63,
              saveCount: 12,
              sharePassword: null,
              shareUser: '测试用户'
            },
            {
              id: 5,
              shareId: 's5',
              fileId: 'f11',
              filename: '代码备份.zip',
              fileType: 9,
              folderType: 0,
              shareType: 2,
              shareTime: '2024-01-11 11:20:00',
              expireTime: '2024-01-18 11:20:00',
              viewCount: 21,
              saveCount: 4,
              sharePassword: 'abc123',
              shareUser: '测试用户'
            },
            {
              id: 6,
              shareId: 's6',
              fileId: 'f2',
              filename: '项目资料',
              fileType: 0,
              folderType: 1,
              shareType: 1,
              shareTime: '2024-01-10 14:15:00',
              expireTime: '2024-01-17 14:15:00',
              viewCount: 89,
              saveCount: 15,
              sharePassword: null,
              shareUser: '测试用户'
            }
          ]
        },
        msg: '获取成功'
      }
    }
  },
  {
    url: '/api/share/shareFile',
    method: 'post',
    response: () => {
      return {
        code: 2000,
        data: {
          shareId: 's' + new Date().getTime(),
          shareUrl: 'https://pan.example.com/s/' + new Date().getTime()
        },
        msg: '分享成功'
      }
    }
  },
  {
    url: '/api/share/cancelShare/:ids',
    method: 'delete',
    response: () => {
      return {
        code: 2000,
        data: null,
        msg: '取消分享成功'
      }
    }
  }
]

export default mockList
