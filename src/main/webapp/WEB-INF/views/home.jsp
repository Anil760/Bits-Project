<%@ page contentType="text/html;charset=UTF-8" %>
<%@ taglib prefix="c" uri="http://java.sun.com/jsp/jstl/core" %>
<%@ taglib prefix="t" tagdir="/WEB-INF/tags/" %>

<t:layout>
    <div class="text-center py-5">
        <h1 class="display-4 text-primary mb-4">
            <i class="fas fa-book-open fa-2x"></i><br>
            Library Management System
        </h1>
        <p class="lead mb-5">2023EB03264,Anil Sonawane</p>
        
        <div class="row justify-content-center">
            <div class="col-md-4 mb-3">
                <c:url value="/books" var="booksUrl"/>
                <a href="${booksUrl}" class="btn btn-primary btn-lg w-100">
                    <i class="fas fa-book fa-2x mb-2 d-block"></i>
                    Manage Books
                </a>
            </div>
            <div class="col-md-4 mb-3">
                <c:url value="/authors" var="authorsUrl"/>
                <a href="${authorsUrl}" class="btn btn-success btn-lg w-100">
                    <i class="fas fa-users fa-2x mb-2 d-block"></i>
                    Manage Authors
                </a>
            </div>
        </div>
        
        <hr class="my-5">
        <p class="text-muted">
            H2 Console:
            <c:url value="/h2-console" var="h2Url"/>
            <a href="${h2Url}" target="_blank">Click here</a>
        </p>
    </div>
</t:layout>
