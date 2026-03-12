const mockList = [
  {
    url: '/api/login',
    method: 'post',
    response: ({ body }) => {
      return {
        code: 2000,
        data: {
          token: 'mock_token_' + new Date().getTime(),
          refreshToken: 'mock_refresh_token_' + new Date().getTime(),
          userInfo: {
            id: 1,
            email: body.email,
            nickname: '测试用户',
            avatar: ''
          }
        },
        msg: '登录成功'
      }
    }
  },
  {
    url: '/api/register',
    method: 'post',
    response: ({ body }) => {
      return {
        code: 2000,
        data: null,
        msg: '注册成功'
      }
    }
  },
  {
    url: '/api/sendEmailCode',
    method: 'post',
    response: () => {
      return {
        code: 2000,
        data: null,
        msg: '验证码已发送'
      }
    }
  },
  {
    url: '/api/getUseSpace',
    method: 'get',
    response: () => {
      return {
        code: 2000,
        data: {
          totalSpace: 107374182400,
          useSpace: 53687091200,
          usageRate: 50
        },
        msg: '获取成功'
      }
    }
  },
  {
    url: '/api/logout',
    method: 'post',
    response: () => {
      return {
        code: 2000,
        data: null,
        msg: '退出成功'
      }
    }
  }
]

export default mockList
