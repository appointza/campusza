using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace Campusza.Utils
{
    /// <summary>
    /// For older endpoints whose requests carry no caller email: refuse the call unless the request has an
    /// authenticated user context (RequestState.usercontext, set by session/JWT middleware). Nothing sets
    /// one today, so these endpoints answer 401 instead of serving data to anyone.
    /// </summary>
    [AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
    public sealed class RequireSessionUserAttribute : Attribute, IAuthorizationFilter
    {
        public void OnAuthorization(AuthorizationFilterContext context)
        {
            var state = context.HttpContext.RequestServices.GetService(typeof(RequestState)) as RequestState;
            if (state?.usercontext != null && state.usercontext.userid > 0)
                return;
            context.Result = new JsonResult(new { message = "Sign in to use this endpoint." })
            {
                StatusCode = StatusCodes.Status401Unauthorized,
            };
        }
    }
}
